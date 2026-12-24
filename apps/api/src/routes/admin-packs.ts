import type { FastifyInstance, FastifyReply } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { getAuthenticatedUser } from '../lib/get-authenticated-user.js';
import { isSiteOwner } from '../lib/site-owner.js';
import {
  changePack,
  createPack,
  deletePack,
  packChangeSchema,
  PackRefused,
  packReport,
  packSchema,
} from '../services/pack-catalog.service.js';

const packParams = z.object({ id: z.string().min(1).max(100) });

/** Making, pricing and publishing packs. Only for the owner of the site. */
export async function adminPackRoutes(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();

  // Before the request is checked, so that nobody else learns what this accepts.
  api.addHook('onRequest', async (request, reply) => {
    if (!isSiteOwner(await getAuthenticatedUser(request))) {
      return reply.code(404).send({ error: 'Not found' });
    }
    void reply.header('Cache-Control', 'private, no-store');
  });

  async function answer<T>(reply: FastifyReply, run: () => Promise<T>) {
    try {
      const result = await run();
      return result || reply.code(404).send({ error: 'Not found' });
    } catch (error) {
      if (error instanceof PackRefused) return reply.code(409).send({ error: error.message });
      throw error;
    }
  }

  api.get('/api/admin/packs', async () => packReport());

  api.post('/api/admin/packs', { schema: { body: packSchema } }, async (request, reply) =>
    answer(reply, () => createPack(request.body)),
  );

  api.patch(
    '/api/admin/packs/:id',
    { schema: { params: packParams, body: packChangeSchema } },
    async (request, reply) => answer(reply, () => changePack(request.params.id, request.body)),
  );

  api.delete('/api/admin/packs/:id', { schema: { params: packParams } }, async (request, reply) =>
    answer(reply, async () => (await deletePack(request.params.id)) && { deleted: true }),
  );
}
