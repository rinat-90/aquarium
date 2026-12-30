import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

import {
  challengeSchema,
  exchangeAppCode,
  finishAppSignIn,
  startAppSignIn,
} from '../lib/app-sign-in.js';
import { googleProvider } from '../lib/google-sign-in.js';
import { createLimit } from '../lib/rate-limit.js';

const startSchema = z.object({
  challenge: challengeSchema,
  email: z.string().max(320).optional(),
});
const finishSchema = z.object({
  error: z.string().max(200).optional(),
});
const exchangeSchema = z.object({
  code: z.string().min(16).max(128),
  secret: z.string().min(32).max(128),
});

/** Google sign-in for the phone app. How it works is in lib/app-sign-in.ts. */
export async function appSignInRoutes(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();

  api.get(
    '/api/app-sign-in/start',
    { ...createLimit, schema: { querystring: startSchema } },
    async (request, reply) => {
      if (!googleProvider()) return reply.code(404).send({ error: 'Not found' });
      const { url, cookies } = await startAppSignIn(request.query.challenge, request.query.email);
      return reply
        .header('set-cookie', cookies)
        .header('cache-control', 'no-store')
        .redirect(url, 302);
    },
  );

  api.get(
    '/api/app-sign-in/finish',
    { ...createLimit, schema: { querystring: finishSchema } },
    async (request, reply) => {
      const { url, cookies } = await finishAppSignIn(
        request.headers.cookie ?? '',
        request.query.error,
      );
      return reply
        .header('set-cookie', cookies)
        .header('cache-control', 'no-store')
        .redirect(url, 302);
    },
  );

  api.post(
    '/api/app-sign-in/exchange',
    { ...createLimit, schema: { body: exchangeSchema } },
    async (request, reply) => {
      const cookies = await exchangeAppCode(request.body.code, request.body.secret);
      if (!cookies) return reply.code(400).send({ error: 'This sign-in has expired. Try again.' });
      return reply.header('set-cookie', cookies).code(204).send();
    },
  );
}
