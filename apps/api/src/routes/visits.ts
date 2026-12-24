import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { getAuthenticatedUser } from '../lib/get-authenticated-user.js';
import { countLimit } from '../lib/rate-limit.js';
import { requireSiteOwner } from '../lib/require-site-owner.js';
import { isSiteOwner } from '../lib/site-owner.js';
import { addOne, BROWSER_COUNTS, visitReport } from '../services/visits.service.js';

/** Visitor numbers. Children use this site, so nothing about a visitor is kept or logged. */
export async function visitRoutes(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();

  api.post(
    '/api/visits',
    {
      ...countLimit,
      bodyLimit: 1024,
      // The usual request log would put an address next to what was counted.
      logLevel: 'error',
      schema: { body: z.object({ name: z.enum(BROWSER_COUNTS) }) },
    },
    async (request, reply) => {
      await addOne(request.body.name);
      return reply.code(204).send();
    },
  );

  // Lets the admin tell someone signed in that they may not come in.
  api.get('/api/admin/access', async (request) => ({
    allowed: isSiteOwner(await getAuthenticatedUser(request)),
  }));

  api.get(
    '/api/admin/visitors',
    {
      onRequest: requireSiteOwner,
      schema: { querystring: z.object({ days: z.coerce.number().int().min(1).max(90) }) },
    },
    async (request) => visitReport(request.query.days),
  );
}
