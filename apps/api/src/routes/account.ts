import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { auth } from '../lib/auth.js';
import { authHeaders, hasPassword, isRightPassword } from '../lib/confirm-identity.js';
import { googleProvider } from '../lib/google-sign-in.js';
import { passwordLimit } from '../lib/rate-limit.js';
import { deleteAccount } from '../services/account.service.js';

/** Without a password, having just signed in is the proof that this is the owner. */
const RECENT_SIGN_IN_MS = 15 * 60 * 1000;

const deletionSchema = z.object({ password: z.string().max(128).optional() });

export async function accountRoutes(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();

  /** Who is asking, and what they have to show before the account can be deleted. */
  async function deletionCheck(headers: Headers) {
    const current = await auth.api.getSession({ headers });
    if (!current) return null;
    const needsPassword = await hasPassword(current.user.id);
    const age = Date.now() - new Date(current.session.createdAt).getTime();
    return {
      userId: current.user.id,
      needsPassword,
      needsSignIn: !needsPassword && age > RECENT_SIGN_IN_MS,
    };
  }

  // Which ways to sign in the page can offer.
  api.get('/api/sign-in-options', async () => ({ google: googleProvider() !== undefined }));

  api.get('/api/account/deletion', async (request, reply) => {
    const check = await deletionCheck(authHeaders(request));
    if (!check) return reply.code(401).send({ error: 'Unauthorized' });
    return { needsPassword: check.needsPassword, needsSignIn: check.needsSignIn };
  });

  api.post(
    '/api/account/delete',
    { ...passwordLimit, schema: { body: deletionSchema } },
    async (request, reply) => {
      const headers = authHeaders(request);
      const check = await deletionCheck(headers);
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
