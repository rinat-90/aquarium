import rateLimit from '@fastify/rate-limit';
import type { FastifyInstance } from 'fastify';
import { clientIp } from './client-ip.js';

/**
 * Per address and minute. One page can load dozens of drawings, and a school
 * can share one address, so the general limit only stops floods.
 */
const REQUESTS_PER_MINUTE = 1200;

const perMinute = (max: number) => ({ rateLimit: { max, timeWindow: 60_000 } });

/** Route config for requests that store something. */
export const createLimit = { config: perMinute(60) };
/** Requests that check a password, so that it cannot be guessed. */
export const passwordLimit = { config: perMinute(10) };
/** A visit sends a few counts, and a class may share one address. */
export const countLimit = { config: perMinute(120) };
/** Each message becomes an email. A class may share one address. */
export const feedbackLimit = { config: { rateLimit: { max: 10, timeWindow: 60 * 60_000 } } };
/** Someone without an account leaves a drawing. A class may share one address. */
export const waitingFishLimit = { config: { rateLimit: { max: 60, timeWindow: 60 * 60_000 } } };
/** A TV asks for a new code every five minutes. */
export const pairingLimit = { config: perMinute(20) };

/** Register before the routes. */
export async function registerRateLimit(app: FastifyInstance) {
  await app.register(rateLimit, {
    max: REQUESTS_PER_MINUTE,
    timeWindow: 60_000,
    cache: 10_000,
    keyGenerator: (request) => clientIp(request.headers, request.socket.remoteAddress),
    errorResponseBuilder: () =>
      Object.assign(new Error('Too many requests. Please wait a minute and try again.'), {
        statusCode: 429,
      }),
  });
}

/** Counts events per key in a fixed window. Used for sockets, which have no routes. */
export function createCounter(max: number, windowMs: number, maxKeys = 10_000) {
  const windows = new Map<string, { count: number; resetAt: number }>();

  return function allow(key: string, now = Date.now()): boolean {
    const current = windows.get(key);
    if (current && current.resetAt > now) {
      current.count += 1;
      return current.count <= max;
    }
    windows.delete(key);
    if (windows.size >= maxKeys) {
      for (const [other, { resetAt }] of windows) if (resetAt <= now) windows.delete(other);
      // Still full: forget the oldest one, so memory stays bounded.
      if (windows.size >= maxKeys) windows.delete(windows.keys().next().value!);
    }
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  };
}
