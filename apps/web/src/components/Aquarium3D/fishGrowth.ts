/** A fish grows after its next bite. One that finds no food grows after this long. */
const LONGEST_WAIT_SECONDS = 9;
const GROWING_SECONDS = 2.4;

export type FishGrowth = ReturnType<typeof createFishGrowth>;

/** Lets one fish grow in front of people's eyes, right after it has eaten. */
export function createFishGrowth(initial: number) {
  let from = initial;
  let to = initial;
  let current = initial;
  let waited = 0;
  /** From 0 to 1, or null while it waits for a bite. */
  let progress: number | null = null;

  return {
    scale: () => current,
    isGrowing: () => current !== to,

    growTo(scale: number) {
      if (scale === to) return;
      from = current;
      to = scale;
      waited = 0;
      progress = null;
    },

    /** Says when it starts, so the moment can be shown. */
    update(deltaTime: number, eats: boolean): 'started' | null {
      if (current === to) return null;
      if (progress === null) {
        waited += deltaTime;
        if (!eats && waited < LONGEST_WAIT_SECONDS) return null;
        progress = 0;
        return 'started';
      }
      progress = Math.min(1, progress + deltaTime / GROWING_SECONDS);
      const eased = progress * progress * (3 - 2 * progress);
      // A little too big for a moment, like a deep breath.
      const swell = Math.sin(Math.PI * progress) * 0.06;
      current = progress === 1 ? to : from + (to - from) * eased + to * swell;
      return null;
    },
  };
}
