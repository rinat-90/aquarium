import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { isAPIError } from 'better-auth/api';
import { z } from 'zod';

import {
  challengeSchema,
  exchangeAppCode,
  finishAppSignIn,
  signInWithAppleAnswer,
  startAppSignIn,
} from '../lib/app-sign-in.js';
import { appleProvider } from '../lib/apple-sign-in.js';
import { googleProvider } from '../lib/google-sign-in.js';
import { createLimit } from '../lib/rate-limit.js';

const startSchema = z.object({
  provider: z.enum(['google', 'apple']).default('google'),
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

const appleSchema = z.object({
  identityToken: z.string().max(5000),
  secret: z.string().min(32).max(128),
  code: z.string().max(1000),
  firstName: z.string().max(100).optional(),
  lastName: z.string().max(100).optional(),
});

/** Google and Apple sign-in for the phone app. How it works is in lib/app-sign-in.ts. */
export async function appSignInRoutes(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();

  api.get(
    '/api/app-sign-in/start',
    { ...createLimit, schema: { querystring: startSchema } },
    async (request, reply) => {
      const { provider, challenge, email } = request.query;
      const isSetUp = provider === 'google' ? googleProvider() : appleProvider();
      if (!isSetUp) return reply.code(404).send({ error: 'Not found' });
      const { url, cookies } = await startAppSignIn(provider, challenge, email);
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

  api.post(
    '/api/app-sign-in/apple',
    { ...createLimit, schema: { body: appleSchema } },
    async (request, reply) => {
      if (!appleProvider()) return reply.code(404).send({ error: 'Not found' });
      try {
        const cookies = await signInWithAppleAnswer(request.body);
        return reply.header('set-cookie', cookies).code(204).send();
      } catch (error) {
        if (!isAPIError(error) || error.statusCode >= 500) throw error;
        // The page explains these codes.
        const code = error.body?.message === 'account not linked' ? 'account_not_linked' : null;
        return reply.code(403).send({ error: code ?? error.body?.code ?? 'failed' });
      }
    },
  );
}
