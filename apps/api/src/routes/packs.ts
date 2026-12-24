import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { prisma } from '@aquarium/database';
import { PACKS, type PackId } from '@aquarium/aquarium-engine/packs';
import { auth } from '../lib/auth.js';
import { authHeaders, hasPassword, isRightPassword } from '../lib/confirm-identity.js';
import { passwordLimit } from '../lib/rate-limit.js';
import { notifyAquariumChanged } from '../realtime/socket.js';
import { addPack, hasShop, ownedPacks, removePack } from '../services/pack.service.js';

/** Without a password, coming straight from Google is the proof that this is a grown-up. */
const JUST_SIGNED_IN_MS = 5 * 60 * 1000;

const packParams = z.object({ id: z.enum(PACKS.map((pack) => pack.id) as [PackId, ...PackId[]]) });
const getPackSchema = z.object({ password: z.string().max(128).optional() });

/**
 * Packs of themes, animals and decorations. There are no payments yet: whoever
 * may see the packs gets them free, to try how it works.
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
    if (!person) return { open: false, owned: [], proof: 'nothing' as const };
    const [owned, proof] = await Promise.all([ownedPacks(person.user.id), proofNeeded(person)]);
    return { open: true, owned, proof };
  });

  api.post(
    '/api/packs/:id',
    { ...passwordLimit, schema: { params: packParams, body: getPackSchema } },
    async (request, reply) => {
      const person = await shopper(request);
      if (!person) return reply.code(404).send({ error: 'Not found' });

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

      await addPack(person.user.id, request.params.id);
      return reply.code(204).send();
    },
  );

  api.delete('/api/packs/:id', { schema: { params: packParams } }, async (request, reply) => {
    const person = await shopper(request);
    const changed = person && (await removePack(person.user.id, request.params.id));
    if (!changed) return reply.code(404).send({ error: 'Not found' });
    for (const aquariumId of changed) notifyAquariumChanged(aquariumId);
    return reply.code(204).send();
  });
}
