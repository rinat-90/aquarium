import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { isAPIError } from 'better-auth/api';
import { z } from 'zod';

import { prisma } from '@aquarium/database';
import { auth } from '../lib/auth.js';
import { googleProvider } from '../lib/google-sign-in.js';
import { passwordLimit } from '../lib/rate-limit.js';
import { deleteAccount } from '../services/account.service.js';

/** Without a password, having just signed in is the proof that this is the owner. */
const RECENT_SIGN_IN_MS = 15 * 60 * 1000;

const deletionSchema = z.object({ password: z.string().max(128).optional() });

const authHeaders = (request: FastifyRequest) =>
  new Headers({ cookie: request.headers.cookie ?? '' });

async function isRightPassword(headers: Headers, password: string) {
  try {
    await auth.api.verifyPassword({ body: { password }, headers });
    return true;
  } catch (error) {
    if (isAPIError(error) && error.statusCode === 400) return false;
    throw error;
  }
}

export async function accountRoutes(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();

  /** Who is asking, and what they have to show before the account can be deleted. */
  async function deletionCheck(headers: Headers) {
    const current = await auth.api.getSession({ headers });
    if (!current) return null;
    const passwords = await prisma.account.count({
      where: { userId: current.user.id, password: { not: null } },
    });
    const age = Date.now() - new Date(current.session.createdAt).getTime();
    return {
      userId: current.user.id,
      needsPassword: passwords > 0,
      needsSignIn: passwords === 0 && age > RECENT_SIGN_IN_MS,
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
