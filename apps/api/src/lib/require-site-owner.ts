import type { FastifyReply, FastifyRequest } from 'fastify';
import { getAuthenticatedUser } from './get-authenticated-user.js';
import { isSiteOwner } from './site-owner.js';

/**
 * Goes before every admin address, as an onRequest hook, so nobody else's input is
 * even read. To them the address does not exist.
 */
export async function requireSiteOwner(request: FastifyRequest, reply: FastifyReply) {
  void reply.header('Cache-Control', 'private, no-store');
  if (!isSiteOwner(await getAuthenticatedUser(request))) {
    return reply.code(404).send({ error: 'Not found' });
  }
}
