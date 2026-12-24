import { prisma } from '@aquarium/database';
import { lastMealBefore } from '@aquarium/aquarium-engine/growth';

/**
 * Somebody fed this aquarium: every fish that has not had its meal yet grows.
 * One statement, so feeding from two phones at once counts once. Returns whether
 * a fish grew.
 */
export async function countMeal(aquariumId: string, now = new Date()) {
  const { count } = await prisma.fish.updateMany({
    where: {
      aquariumId,
      OR: [{ lastMealAt: null }, { lastMealAt: { lte: lastMealBefore(now.getTime()) } }],
    },
    data: { meals: { increment: 1 }, lastMealAt: now },
  });
  return count > 0;
}
