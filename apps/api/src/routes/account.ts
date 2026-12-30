import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { appleProvider } from '../lib/apple-sign-in.js';
import { auth } from '../lib/auth.js';
import { authHeaders, checkIdentity, isRightPassword } from '../lib/confirm-identity.js';
import { googleProvider } from '../lib/google-sign-in.js';
import { passwordLimit } from '../lib/rate-limit.js';
import { deleteAccount } from '../services/account.service.js';

const deletionSchema = z.object({ password: z.string().max(128).optional() });

export async function accountRoutes(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();

  // Which ways to sign in the page can offer.
  api.get('/api/sign-in-options', async () => ({
    google: googleProvider() !== undefined,
    apple: appleProvider() !== undefined,
  }));

  api.get('/api/account/deletion', async (request, reply) => {
    const check = await checkIdentity(authHeaders(request));
    if (!check) return reply.code(401).send({ error: 'Unauthorized' });
    const { needsPassword, needsSignIn, signIns } = check;
    return { needsPassword, needsSignIn, signIns };
  });

  api.post(
    '/api/account/delete',
    { ...passwordLimit, schema: { body: deletionSchema } },
    async (request, reply) => {
      const headers = authHeaders(request);
      const check = await checkIdentity(headers);
      if (!check) return reply.code(401).send({ error: 'Unauthorized' });

      if (check.needsSignIn) {
        return reply.code(403).send({ error: 'Sign in again to delete your account.' });
      }
      if (check.needsPassword) {
        const { password } = request.body;
        if (!password || !(await isRightPassword(headers, password))) {
          return reply.code(403).send({ error: 'That is not your password. Try again.' });
        }
      }

      await deleteAccount(check.userId, request.log);

      // The sign-in is gone already. This clears its cookie.
      const signedOut = await auth.api.signOut({ headers, returnHeaders: true });
      return reply.header('set-cookie', signedOut.headers.getSetCookie()).code(204).send();
    },
  );
}
