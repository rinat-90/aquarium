import { prisma } from '@aquarium/database';
import { hasRoom, lockOwner } from './capacity.service.js';

/** Company for the first fish of a new account. Small, so that fish stays the star. */
export const STARTER_FISH = [
  { name: 'Pip', species: 'clownfish', bodyColor: '#ff6a13', finColor: '#ff7d1f', size: 0.8 },
  { name: 'Dot', species: 'blue-tang', bodyColor: '#1f5cff', finColor: '#ffd21f', size: 0.8 },
];

/**
 * Ends the introduction. The first time, two fish move into the new aquarium,
 * so that a first drawing does not swim alone. They are ordinary fish: the owner
 * can rename them, move them to the album or delete them.
 *
 * Returns null when there is no such account. `aquariumId` is set if fish moved in.
 */
export async function completeOnboarding(
  ownerId: string,
): Promise<{ aquariumId: string | null } | null> {
  return prisma.$transaction(async (tx) => {
    await lockOwner(tx, ownerId);
    const user = await tx.user.findUnique({
      where: { id: ownerId },
      select: { onboardingCompleted: true },
    });
    if (!user) return null;
    if (user.onboardingCompleted) return { aquariumId: null };
    await tx.user.update({ where: { id: ownerId }, data: { onboardingCompleted: true } });

    // Somebody who has already made aquariums or several fish did not just arrive.
    const [aquariums, fishCount] = await Promise.all([
      tx.aquarium.findMany({ where: { ownerId }, select: { id: true }, take: 2 }),
      tx.fish.count({ where: { ownerId } }),
    ]);
    if (aquariums.length !== 1 || fishCount > 1) return { aquariumId: null };

    const aquariumId = aquariums[0].id;
    const sizes = STARTER_FISH.map((fish) => fish.size);
    if (!(await hasRoom(tx, aquariumId, sizes))) return { aquariumId: null };
    await tx.fish.createMany({
      data: STARTER_FISH.map((fish) => ({ ...fish, ownerId, aquariumId })),
    });
    return { aquariumId };
  });
}
