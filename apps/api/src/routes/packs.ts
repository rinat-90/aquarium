import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import Stripe from 'stripe';
import { z } from 'zod';
import { prisma } from '@aquarium/database';
import { auth } from '../lib/auth.js';
import { authHeaders, hasPassword, isRightPassword, signInsOf } from '../lib/confirm-identity.js';
import { reportServerError } from '../lib/error-alerts.js';
import { createLimit, passwordLimit } from '../lib/rate-limit.js';
import { payments } from '../lib/stripe.js';
import { notifyAquariumChanged } from '../realtime/socket.js';
import {
  finishCheckout,
  paidPacks,
  refundPack,
  startCheckout,
} from '../services/pack-payment.service.js';
import { findPack } from '../services/pack-catalog.service.js';
import { addPack, hasShop, ownedPacks, removePack, shopFor } from '../services/pack.service.js';

/** Without a password, coming straight from Google or Apple is the proof that this is a grown-up. */
const JUST_SIGNED_IN_MS = 5 * 60 * 1000;

const packParams = z.object({ id: z.string().min(1).max(100) });
const getPackSchema = z.object({
  password: z.string().max(128).optional(),
  /** The page to come back to after paying. */
  returnTo: z
    .string()
    .max(500)
    .regex(/^\/(?![/\\])/)
    .default('/aquariums'),
});
const checkoutParams = z.object({ sessionId: z.string().regex(/^cs_\w{1,200}$/) });

/** Stripe's own words are for us, not for the person who pays. */
export function stripeProblem(error: unknown, request: FastifyRequest, reply: FastifyReply) {
  if (!(error instanceof Stripe.errors.StripeError)) throw error;
  request.log.error({ err: error }, 'Stripe refused');
  reportServerError(error, `${request.method} ${request.routeOptions.url}`);
  return reply.code(502).send({ error: 'The payment service did not answer. Please try again.' });
}

/**
 * Packs of themes, animals and decorations. They are paid on Stripe's page, only
 * with test cards for now. Until Stripe is set up, whoever may see the packs gets
 * them free, to try how it works.
 */
export async function packRoutes(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();

  async function shopper(request: FastifyRequest) {
    const headers = authHeaders(request);
    const current = await auth.api.getSession({ headers });
    return current && hasShop(current.user) ? { headers, ...current } : null;
  }

  /** How the person shows, for every single pack, that a child is not tapping. */
  async function proofNeeded({ user, session }: NonNullable<Awaited<ReturnType<typeof shopper>>>) {
    if (await hasPassword(user.id)) return 'password' as const;
    const signedInAt = new Date(session.createdAt).getTime();
    const last = await prisma.packOwnership.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });
    const isFresh =
      Date.now() - signedInAt < JUST_SIGNED_IN_MS &&
      // One sign-in is good for one pack.
      (!last || last.createdAt.getTime() < signedInAt);
    return isFresh ? ('nothing' as const) : ('sign-in' as const);
  }

  api.get('/api/packs', async (request, reply) => {
    void reply.header('Cache-Control', 'private, no-store');
    const person = await shopper(request);
    if (!person) {
      return {
        open: false,
        packs: [],
        hidden: { themes: [], species: [], decorations: [] },
        owned: [],
        proof: 'nothing' as const,
        signIns: [],
        payments: false,
        paid: {},
      };
    }
    const [shop, proof, paid, signIns] = await Promise.all([
      shopFor(person.user.id),
      proofNeeded(person),
      paidPacks(person.user.id),
      signInsOf(person.user.id),
    ]);
    return { open: true, ...shop, proof, signIns, payments: payments() !== null, paid };
  });

  api.post(
    '/api/packs/:id',
    { ...passwordLimit, schema: { params: packParams, body: getPackSchema } },
    async (request, reply) => {
      const person = await shopper(request);
      if (!person) return reply.code(404).send({ error: 'Not found' });

      const pack = await findPack(request.params.id);
      if (!pack?.published) return reply.code(404).send({ error: 'This pack is not for sale.' });

      const proof = await proofNeeded(person);
      if (proof === 'sign-in') {
        return reply.code(403).send({ error: 'Sign in again to get this pack.' });
      }
      const { password } = request.body;
      if (
        proof === 'password' &&
        (!password || !(await isRightPassword(person.headers, password)))
      ) {
        return reply.code(403).send({ error: 'That is not your password. Try again.' });
      }

      if ((await ownedPacks(person.user.id)).includes(pack.id)) {
        return reply.code(409).send({ error: 'You already have this pack.' });
      }
      const active = payments();
      if (!active) {
        await addPack(person.user.id, pack.id);
        return { url: null };
      }
      try {
        const { returnTo } = request.body;
        return { url: await startCheckout(active.stripe, person.user.id, pack, returnTo) };
      } catch (error) {
        return stripeProblem(error, request, reply);
      }
    },
  );

  /** The browser is back from Stripe. Usually Stripe has told us already. */
  api.post(
    '/api/packs/checkout/:sessionId',
    { ...createLimit, schema: { params: checkoutParams } },
    async (request, reply) => {
      const person = await shopper(request);
      const active = payments();
      if (!person || !active) return reply.code(404).send({ error: 'Not found' });
      try {
        const { sessionId } = request.params;
        const status = await finishCheckout(active.stripe, sessionId, person.user.id);
        return status ? { status } : reply.code(404).send({ error: 'Not found' });
      } catch (error) {
        return stripeProblem(error, request, reply);
      }
    },
  );

  api.delete('/api/packs/:id', { schema: { params: packParams } }, async (request, reply) => {
    const person = await shopper(request);
    if (!person) return reply.code(404).send({ error: 'Not found' });
    let changed;
    try {
      changed =
        (await refundPack(payments()?.stripe, person.user.id, request.params.id)) ??
        (await removePack(person.user.id, request.params.id));
    } catch (error) {
      return stripeProblem(error, request, reply);
    }
    if (!changed) return reply.code(404).send({ error: 'Not found' });
    if (changed === 'too-late') {
      return reply.code(409).send({ error: 'A pack can be given back for 14 days.' });
    }
    for (const aquariumId of changed) notifyAquariumChanged(aquariumId);
    return reply.code(204).send();
  });
}
