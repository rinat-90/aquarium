import { prisma } from '@aquarium/database';
import type { FastifyBaseLogger } from 'fastify';
import { endAppleSignIns } from '../lib/apple-sign-in.js';
import { removeTextures } from '../lib/texture-storage.js';
import { disconnectAccount } from '../realtime/socket.js';
import { lockOwner } from './capacity.service.js';

type Shown = { aquariums: { id: string }[]; displays: { id: string }[] };

function disconnect(userId: string, { aquariums, displays }: Shown) {
  disconnectAccount({
    userId,
    aquariumIds: aquariums.map(({ id }) => id),
    displaySessionIds: displays.map(({ id }) => id),
  });
}

/**
 * Closes an account without deleting anything. The person is signed out and cannot
 * sign in, which auth.ts checks. TVs are disconnected, and links and guest codes stop
 * working until the account is opened again. Returns whether there was such an account.
 */
export async function blockAccount(userId: string) {
  const shown = await prisma.$transaction(async (tx) => {
    await lockOwner(tx, userId);
    const blocked = await tx.user.updateMany({
      where: { id: userId },
      data: { blockedAt: new Date() },
    });
    if (blocked.count === 0) return null;
    const owned = { where: { ownerId: userId }, select: { id: true } };
    const aquariums = await tx.aquarium.findMany(owned);
    const displays = await tx.tvDisplaySession.findMany(owned);
    await tx.session.deleteMany({ where: { userId } });
    await tx.tvDisplaySession.deleteMany({ where: { ownerId: userId } });
    await tx.tvPairingSession.deleteMany({ where: { approvedByUserId: userId } });
    return { aquariums, displays };
  });
  if (shown) disconnect(userId, shown);
  return shown !== null;
}

export async function unblockAccount(userId: string) {
  const opened = await prisma.user.updateMany({
    where: { id: userId },
    data: { blockedAt: null },
  });
  return opened.count > 0;
}

/**
 * Delete a person and everything they have: aquariums, fish, drawings, shared
 * links, sign-ins and TVs. Either all of the rows go or none of them.
 */
export async function deleteAccount(userId: string, log: FastifyBaseLogger) {
  const { fish, appleTokens, ...shown } = await prisma.$transaction(async (tx) => {
    // A guest who is adding a fish right now either finishes first or finds no aquarium.
    await lockOwner(tx, userId);

    const owned = { where: { ownerId: userId }, select: { id: true } };
    const fish = await tx.fish.findMany({
      where: { ownerId: userId },
      select: { paintKey: true, sharePictureKey: true },
    });
    const aquariums = await tx.aquarium.findMany(owned);
    const displays = await tx.tvDisplaySession.findMany(owned);

    const apple = await tx.account.findMany({
      where: { userId, providerId: 'apple' },
      select: { refreshToken: true },
    });

    // These only hold the person's id, so the database does not remove them by itself.
    await tx.tvDisplaySession.deleteMany({ where: { ownerId: userId } });
    await tx.tvPairingSession.deleteMany({ where: { approvedByUserId: userId } });
    await tx.verification.deleteMany({ where: { value: userId } });

    // Takes the aquariums, fish, sessions and passwords with it.
    await tx.user.deleteMany({ where: { id: userId } });
    const appleTokens = apple.flatMap(({ refreshToken }) => refreshToken ?? []);
    return { fish, appleTokens, aquariums, displays };
  });

  disconnect(userId, shown);
  await endAppleSignIns(appleTokens);
  await removeTextures(
    fish.flatMap(({ paintKey, sharePictureKey }) => [paintKey, sharePictureKey]),
    log,
  );
}
