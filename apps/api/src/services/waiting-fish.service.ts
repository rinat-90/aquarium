import { createHash } from 'node:crypto';
import { prisma } from '@aquarium/database';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Until somebody confirms the email that leads to it. */
const UNCLAIMED_DAYS = 7;
/** Once it has an owner, and as long as other browsers may ask whether it moved in. */
const CLAIMED_DAYS = 30;
/** Anyone can leave a fish, so there is an end to how much room they get. */
const MAX_UNCLAIMED = 300;

const CODE_PATTERN = /^[A-Za-z0-9_-]{32}$/;

export type NewWaitingFish = {
  name?: string;
  artist?: string | null;
  size: number;
  headDirection?: string;
  image: Buffer;
};

const inDays = (days: number) => new Date(Date.now() + days * DAY_MS);
const hash = (code: string) => createHash('sha256').update(code).digest('hex');

export const isFishCode = (code: unknown): code is string =>
  typeof code === 'string' && CODE_PATTERN.test(code);

/**
 * Keep a fish that was made before signing up. The browser picks the code, so
 * sending the same fish again changes nothing. Returns false when there is no room.
 */
export async function keepWaitingFish(code: string, fish: NewWaitingFish): Promise<boolean> {
  const codeHash = hash(code);
  const known = await prisma.waitingFish.updateMany({
    where: { codeHash, userId: null, settledAt: null },
    data: { expiresAt: inDays(UNCLAIMED_DAYS) },
  });
  if (known.count > 0 || (await prisma.waitingFish.count({ where: { codeHash } })) > 0) return true;

  const unclaimed = await prisma.waitingFish.count({ where: { userId: null, settledAt: null } });
  if (unclaimed >= MAX_UNCLAIMED) return false;
  await prisma.waitingFish.createMany({
    data: [
      {
        ...fish,
        image: new Uint8Array(fish.image),
        codeHash,
        expiresAt: inDays(UNCLAIMED_DAYS),
      },
    ],
    // The same request may have arrived twice.
    skipDuplicates: true,
  });
  return true;
}

/** The email was confirmed, on whatever device: from now on the fish belongs to that account. */
export async function claimWaitingFish(code: string, userId: string) {
  if (!isFishCode(code)) return;
  await prisma.waitingFish.updateMany({
    where: { codeHash: hash(code), userId: null, settledAt: null, expiresAt: { gt: new Date() } },
    data: { userId, expiresAt: inDays(CLAIMED_DAYS) },
  });
}

/** The fish that waits for this person, if any. */
export function findWaitingFish(userId: string) {
  return prisma.waitingFish.findFirst({
    where: { userId, settledAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
    select: { id: true, name: true, artist: true, size: true, headDirection: true, image: true },
  });
}

/** Whether the fish with this code has moved in or was turned away, on any device. */
export async function isSettled(code: string): Promise<boolean> {
  const settled = await prisma.waitingFish.count({
    where: { codeHash: hash(code), settledAt: { not: null } },
  });
  return settled > 0;
}

/** Forget the drawing, but remember that it is done, so that no other device offers it again. */
export async function settleWaitingFish(userId: string, fish: { id: string } | { code: string }) {
  await prisma.waitingFish.updateMany({
    where: {
      ...('id' in fish
        ? { id: fish.id, userId }
        : { codeHash: hash(fish.code), OR: [{ userId }, { userId: null }] }),
      settledAt: null,
    },
    data: {
      userId,
      settledAt: new Date(),
      expiresAt: inDays(CLAIMED_DAYS),
      name: null,
      artist: null,
      image: null,
    },
  });
}

export async function removeExpiredWaitingFish(now = Date.now()) {
  const { count } = await prisma.waitingFish.deleteMany({
    where: { expiresAt: { lt: new Date(now) } },
  });
  return count;
}
