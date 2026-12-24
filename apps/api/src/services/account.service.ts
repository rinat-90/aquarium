import { prisma } from '@aquarium/database';
import type { FastifyBaseLogger } from 'fastify';
import { removeTextures } from '../lib/texture-storage.js';
import { disconnectAccount } from '../realtime/socket.js';
import { lockOwner } from './capacity.service.js';

/**
 * Delete a person and everything they have: aquariums, fish, drawings, shared
 * links, sign-ins and TVs. Either all of the rows go or none of them.
 */
export async function deleteAccount(userId: string, log: FastifyBaseLogger) {
  const { fish, aquariums, displays } = await prisma.$transaction(async (tx) => {
    // A guest who is adding a fish right now either finishes first or finds no aquarium.
    await lockOwner(tx, userId);

    const owned = { where: { ownerId: userId }, select: { id: true } };
    const fish = await tx.fish.findMany({
      where: { ownerId: userId },
      select: { paintKey: true, sharePictureKey: true },
    });
    const aquariums = await tx.aquarium.findMany(owned);
    const displays = await tx.tvDisplaySession.findMany(owned);

    // These only hold the person's id, so the database does not remove them by itself.
    await tx.tvDisplaySession.deleteMany({ where: { ownerId: userId } });
    await tx.tvPairingSession.deleteMany({ where: { approvedByUserId: userId } });
    await tx.verification.deleteMany({ where: { value: userId } });

    // Takes the aquariums, fish, sessions and passwords with it.
    await tx.user.deleteMany({ where: { id: userId } });
    return { fish, aquariums, displays };
  });

  disconnectAccount({
    userId,
    aquariumIds: aquariums.map(({ id }) => id),
    displaySessionIds: displays.map(({ id }) => id),
  });
  await removeTextures(
    fish.flatMap(({ paintKey, sharePictureKey }) => [paintKey, sharePictureKey]),
    log,
  );
}
