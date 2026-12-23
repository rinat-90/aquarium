import { prisma } from '@aquarium/database';

type Transaction = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
type FishWhere = { id?: string; aquariumId?: string; ownerId: string };

/**
 * Take fish out of their aquarium. They stay in the owner's album, which holds
 * every fish: one without an aquarium is only there. A drawn fish whose picture
 * never arrived, such as after a failed upload, has nothing to keep and is deleted.
 * Returns whether there were such fish.
 */
export async function moveToAlbum(tx: Transaction, where: FishWhere) {
  const unfinished = await tx.fish.deleteMany({
    where: { ...where, species: 'drawn', paintKey: null },
  });
  const kept = await tx.fish.updateMany({ where, data: { aquariumId: null } });
  return unfinished.count + kept.count > 0;
}
