import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { prisma } from '@aquarium/database';
import { authHeaders, checkIdentity, isRightPassword } from '../lib/confirm-identity.js';
import { getAuthenticatedUser } from '../lib/get-authenticated-user.js';
import { readForDisplay } from '../lib/light-texture.js';
import { passwordLimit } from '../lib/rate-limit.js';
import { requireSiteOwner } from '../lib/require-site-owner.js';
import { payments } from '../lib/stripe.js';
import { TEXTURE_KEY_PATTERN } from '../lib/texture-storage.js';
import { notifyAquariumChanged } from '../realtime/socket.js';
import { blockAccount, deleteAccount, unblockAccount } from '../services/account.service.js';
import {
  findFamily,
  listFamilies,
  listFamilyFish,
  listPurchases,
  listSharedFish,
} from '../services/admin.service.js';
import { deleteFish, stopSharingFish } from '../services/fish.service.js';
import { refundPack } from '../services/pack-payment.service.js';
import { stripeProblem } from './packs.js';

const idParams = z.strictObject({ id: z.string().min(1).max(300) });
const skip = z.coerce.number().int().min(0).max(1_000_000).default(0);
const pageQuery = z.object({ skip });

const NOT_FOUND = { error: 'Not found' };
const YOURSELF = { error: 'This is your own account.' };

/** What the owner of the site can see and do. For anyone else none of it exists. */
export async function adminRoutes(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();
  app.addHook('onRequest', requireSiteOwner);

  // The search travels in the body, because addresses end up in logs.
  api.post(
    '/api/admin/families',
    { schema: { body: z.strictObject({ search: z.string().trim().max(200).default(''), skip }) } },
    async (request) => listFamilies(request.body.search, request.body.skip),
  );

  api.get('/api/admin/families/:id', { schema: { params: idParams } }, async (request, reply) => {
    const family = await findFamily(request.params.id);
    if (!family) return reply.code(404).send(NOT_FOUND);
    const me = await getAuthenticatedUser(request);
    return { ...family, isYou: family.id === me?.id };
  });

  // Only when the owner of the site asks to see them: these are private drawings.
  api.get('/api/admin/families/:id/fish', { schema: { params: idParams } }, async (request) =>
    listFamilyFish(request.params.id),
  );

  api.post(
    '/api/admin/families/:id/block',
    { schema: { params: idParams } },
    async (request, reply) => {
      const { id } = request.params;
      if (id === (await getAuthenticatedUser(request))?.id) return reply.code(409).send(YOURSELF);
      if (!(await blockAccount(id))) return reply.code(404).send(NOT_FOUND);
      return reply.code(204).send();
    },
  );

  api.post(
    '/api/admin/families/:id/unblock',
    { schema: { params: idParams } },
    async (request, reply) => {
      if (!(await unblockAccount(request.params.id))) return reply.code(404).send(NOT_FOUND);
      return reply.code(204).send();
    },
  );

  // Asks for the same proof as deleting one's own account: a child may hold the phone.
  api.post(
    '/api/admin/families/:id/delete',
    {
      ...passwordLimit,
      schema: { params: idParams, body: z.object({ password: z.string().max(128).optional() }) },
    },
    async (request, reply) => {
      const headers = authHeaders(request);
      const check = await checkIdentity(headers);
      if (!check) return reply.code(404).send(NOT_FOUND);
      const { id } = request.params;
      if (id === check.userId) return reply.code(409).send(YOURSELF);

      if (check.needsSignIn) {
        return reply.code(403).send({ error: 'Sign in again to delete an account.' });
      }
      const { password } = request.body;
      if (check.needsPassword && !(password && (await isRightPassword(headers, password)))) {
        return reply.code(403).send({ error: 'That is not your password. Try again.' });
      }
      if ((await prisma.user.count({ where: { id } })) === 0) {
        return reply.code(404).send(NOT_FOUND);
      }
      await deleteAccount(id, request.log);
      return reply.code(204).send();
    },
  );

  api.get('/api/admin/shared-fish', { schema: { querystring: pageQuery } }, async (request) =>
    listSharedFish(request.query.skip),
  );

  const findFish = (id: string) =>
    prisma.fish.findUnique({ where: { id }, select: { id: true, ownerId: true, paintKey: true } });

  api.get(
    '/api/admin/fish/:id/texture',
    { schema: { params: idParams } },
    async (request, reply) => {
      const key = (await findFish(request.params.id))?.paintKey;
      const drawing =
        key && TEXTURE_KEY_PATTERN.test(key) ? await readForDisplay(key, request.log) : null;
      if (!drawing) return reply.code(404).send(NOT_FOUND);
      return reply.type(drawing.type).send(drawing.data);
    },
  );

  api.delete('/api/admin/fish/:id', { schema: { params: idParams } }, async (request, reply) => {
    const fish = await findFish(request.params.id);
    if (!fish || !(await deleteFish(fish, request.log))) return reply.code(404).send(NOT_FOUND);
    return reply.code(204).send();
  });

  api.delete(
    '/api/admin/fish/:id/share',
    { schema: { params: idParams } },
    async (request, reply) => {
      const fish = await findFish(request.params.id);
      if (!fish || !(await stopSharingFish(fish, request.log))) {
        return reply.code(404).send(NOT_FOUND);
      }
      return reply.code(204).send();
    },
  );

  api.get('/api/admin/purchases', { schema: { querystring: pageQuery } }, async (request) =>
    listPurchases(request.query.skip),
  );

  api.post(
    '/api/admin/purchases/:id/refund',
    { schema: { params: idParams } },
    async (request, reply) => {
      const purchase = await prisma.packPurchase.findUnique({ where: { id: request.params.id } });
      if (!purchase) return reply.code(404).send(NOT_FOUND);
      if (purchase.refundedAt) {
        return reply.code(409).send({ error: 'This payment was already refunded.' });
      }
      const stripe = payments()?.stripe;
      if (!stripe) return reply.code(409).send({ error: 'Payments are turned off.' });
      let changed;
      try {
        changed = await refundPack(stripe, purchase.userId, purchase.packId);
      } catch (error) {
        return stripeProblem(error, request, reply);
      }
      if (changed === 'too-late') {
        return reply.code(409).send({ error: 'Payments can be refunded here for 14 days.' });
      }
      for (const aquariumId of changed ?? []) notifyAquariumChanged(aquariumId);
      return reply.code(204).send();
    },
  );
}
