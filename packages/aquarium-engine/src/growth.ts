/**
 * Fish grow on the days somebody feeds them. A fish that is not fed waits as it
 * is: it is never hungry, never shrinks and never dies.
 */
export const GROWTH_STAGES = [
  { id: 'baby', name: 'Baby', meals: 0 },
  { id: 'young', name: 'Young', meals: 3 },
  { id: 'grown', name: 'Grown up', meals: 8 },
  { id: 'old-friend', name: 'Old friend', meals: 30 },
] as const;

export type GrowthStage = (typeof GROWTH_STAGES)[number];

const GROWN_MEALS = 8;
const BABY_SCALE = 0.68;

/** Feeding again sooner is still fun, but does not make a fish grow. */
export const HOURS_BETWEEN_MEALS = 16;
const MEAL_GAP_MS = HOURS_BETWEEN_MEALS * 60 * 60 * 1000;

/** What a fish has eaten so far. Fish that only appear in a show have none of this. */
export type Meals = {
  /** Meals that made it grow. */
  meals?: number;
  lastMealAt?: string | Date | null;
};

export function growthStage(meals: number): GrowthStage {
  return [...GROWTH_STAGES].reverse().find((stage) => meals >= stage.meals) ?? GROWTH_STAGES[0];
}

export function nextStage(meals: number): GrowthStage | null {
  return GROWTH_STAGES.find((stage) => meals < stage.meals) ?? null;
}

/**
 * Share of its full size. The size chosen for a fish is the one it grows up to,
 * so a growing fish never needs more room than the aquarium already counts.
 */
export function growthScale(meals: number | undefined): number {
  if (meals === undefined) return 1;
  return BABY_SCALE + (1 - BABY_SCALE) * Math.min(1, Math.max(0, meals) / GROWN_MEALS);
}

/** When the next meal counts, or null when it does already. */
export function nextMealAt({ lastMealAt }: Meals, now = Date.now()): Date | null {
  if (!lastMealAt) return null;
  const next = new Date(lastMealAt).getTime() + MEAL_GAP_MS;
  return next > now ? new Date(next) : null;
}

/** Fish that had their last meal at or before this moment can grow again. */
export const lastMealBefore = (now = Date.now()) => new Date(now - MEAL_GAP_MS);

/** Whether feeding it now makes it bigger. */
export function canGrow(fish: Meals, now = Date.now()): boolean {
  return fish.meals !== undefined && fish.meals < GROWN_MEALS && nextMealAt(fish, now) === null;
}
