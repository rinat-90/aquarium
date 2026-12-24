import { prisma } from '@aquarium/database';
import type { FastifyBaseLogger } from 'fastify';
import { reportServerError } from '../lib/error-alerts.js';
import { removeExpiredWaitingFish } from './waiting-fish.service.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * Delete TV codes that expired over a day ago, and TV sessions that expired or
 * were revoked over 30 days ago. Neither can be used again.
 */
export async function removeExpiredTvRows(now = Date.now()) {
  const pairings = await prisma.tvPairingSession.deleteMany({
    where: { expiresAt: { lt: new Date(now - DAY_MS) } },
  });
  const monthAgo = new Date(now - 30 * DAY_MS);
  const displays = await prisma.tvDisplaySession.deleteMany({
    where: { OR: [{ expiresAt: { lt: monthAgo } }, { revokedAt: { lt: monthAgo } }] },
  });
  return { pairings: pairings.count, displays: displays.count };
}

/** Clean up now and then every six hours. Returns a function that stops it. */
export function startCleanup(log: FastifyBaseLogger) {
  const run = async () => {
    try {
      log.info(await removeExpiredTvRows(), 'Removed expired TV rows');
    } catch (error) {
      log.error(error, 'Could not remove expired TV rows');
      reportServerError(error, 'removing expired TV rows');
    }
    try {
      log.info({ fish: await removeExpiredWaitingFish() }, 'Removed expired waiting fish');
    } catch (error) {
      log.error(error, 'Could not remove expired waiting fish');
      reportServerError(error, 'removing expired waiting fish');
    }
  };
  void run();
  const timer = setInterval(() => void run(), 6 * HOUR_MS);
  timer.unref();
  return () => clearInterval(timer);
}
