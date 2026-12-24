import type { prisma } from '@aquarium/database';
import { fitsInAquarium } from '@aquarium/aquarium-engine/capacity';

export type Transaction = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/** Far above what a family needs. They stop one account from filling the disk. */
export const MAX_AQUARIUMS_PER_USER = 50;
export const MAX_FISH_PER_USER = 1000;

export const NO_ROOM = 'Not enough space in this aquarium.';

/** Make changes for one owner wait for each other, so two saves cannot both take the last space. */
export async function lockOwner(tx: Transaction, ownerId: string) {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${ownerId} FOR UPDATE`;
}

/** Whether fish of these sizes fit beside the ones already there. */
export async function hasRoom(
  tx: Transaction,
  aquariumId: string,
  sizes: number[],
  ignoreFishId?: string,
) {
  const present = await tx.fish.findMany({
    where: { aquariumId, ...(ignoreFishId && { id: { not: ignoreFishId } }) },
    select: { size: true },
  });
  return fitsInAquarium([...present.map((fish) => fish.size), ...sizes]);
}
