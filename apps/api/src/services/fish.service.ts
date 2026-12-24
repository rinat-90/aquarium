import { prisma } from '@aquarium/database';
import type { FastifyBaseLogger } from 'fastify';
import { removeTextures } from '../lib/texture-storage.js';
import { notifyAquariumChanged } from '../realtime/socket.js';
import { lockOwner } from './capacity.service.js';

type OwnedFish = { id: string; ownerId: string };

/** Deletes a fish and its drawing for good. Returns whether there was one. */
export async function deleteFish({ id, ownerId }: OwnedFish, log: FastifyBaseLogger) {
  const where = { id, ownerId };
  const fish = await prisma.fish.findFirst({
    where,
    select: { aquariumId: true, paintKey: true, sharePictureKey: true },
  });
  if (!fish || (await prisma.fish.deleteMany({ where })).count === 0) return false;

  await removeTextures([fish.paintKey, fish.sharePictureKey], log);
  if (fish.aquariumId) notifyAquariumChanged(fish.aquariumId);
  return true;
}

/** Ends the link to a fish. It never works again. Returns whether there was such a fish. */
export async function stopSharingFish({ id, ownerId }: OwnedFish, log: FastifyBaseLogger) {
  const where = { id, ownerId };
  const fish = await prisma.$transaction(async (tx) => {
    await lockOwner(tx, ownerId);
    const found = await tx.fish.findFirst({ where, select: { sharePictureKey: true } });
    await tx.fish.updateMany({ where, data: { shareCode: null, sharePictureKey: null } });
    return found;
  });
  if (!fish) return false;

  await removeTextures([fish.sharePictureKey], log);
  return true;
}
