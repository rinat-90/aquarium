import type { FastifyRequest } from 'fastify';
import { isAPIError } from 'better-auth/api';
import { prisma } from '@aquarium/database';
import { auth } from './auth.js';

export const authHeaders = (request: FastifyRequest) =>
  new Headers({ cookie: request.headers.cookie ?? '' });

/** People who only use Google or Apple have none. */
export async function hasPassword(userId: string) {
  return (await prisma.account.count({ where: { userId, password: { not: null } } })) > 0;
}

/** Whether this person comes in through Google, Apple or both. Another one would open another account. */
export async function signInsOf(userId: string) {
  const accounts = await prisma.account.findMany({
    where: { userId },
    select: { providerId: true },
  });
  return (['google', 'apple'] as const).filter((provider) =>
    accounts.some(({ providerId }) => providerId === provider),
  );
}

/** Without a password, having just signed in is the proof that this is the account's owner. */
const RECENT_SIGN_IN_MS = 15 * 60 * 1000;

/** Who is asking, and what they have to show before an account can be deleted. */
export async function checkIdentity(headers: Headers) {
  const current = await auth.api.getSession({ headers });
  if (!current) return null;
  const needsPassword = await hasPassword(current.user.id);
  const age = Date.now() - new Date(current.session.createdAt).getTime();
  return {
    userId: current.user.id,
    needsPassword,
    signIns: await signInsOf(current.user.id),
    needsSignIn: !needsPassword && age > RECENT_SIGN_IN_MS,
  };
}

export async function isRightPassword(headers: Headers, password: string) {
  try {
    await auth.api.verifyPassword({ body: { password }, headers });
    return true;
  } catch (error) {
    if (isAPIError(error) && error.statusCode === 400) return false;
    throw error;
  }
}
