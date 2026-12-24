import type { FastifyRequest } from 'fastify';
import { isAPIError } from 'better-auth/api';
import { prisma } from '@aquarium/database';
import { auth } from './auth.js';

export const authHeaders = (request: FastifyRequest) =>
  new Headers({ cookie: request.headers.cookie ?? '' });

/** People who only use Google have none. */
export async function hasPassword(userId: string) {
  return (await prisma.account.count({ where: { userId, password: { not: null } } })) > 0;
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
