export type SwimmingPosition = { x: number; y: number; z: number };

// The simulation keeps a normal-size fish within about ±3.45 vertically.
// Stay inside that, or restored fish are all clamped to the surface.
const RESTORED_MIN_Y = -2.8;
const RESTORED_MAX_Y = 3.1;

// Stable, inexpensive distribution for fish restored with an aquarium.
// New additions retain the engine's center spawn and welcome animation.
export function restoredFishPosition(id: string, index: number): SwimmingPosition {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  }
  const fraction = (value: number) => (value >>> 0) / 4294967296;
  const angle = index * 2.399963229728653 + fraction(hash) * 0.6;
  const radius = Math.sqrt((index + 0.5) / (index + 1.5));
  return {
    x: Math.cos(angle) * radius * 5.8,
    y: RESTORED_MIN_Y + fraction(Math.imul(hash, 1597334677)) * (RESTORED_MAX_Y - RESTORED_MIN_Y),
    z: Math.sin(angle) * radius * 3.4,
  };
}

/**
 * Decide whether a fish that was already in the first snapshot is new.
 *
 * Returning from the fish creator, the other fish of this aquarium have a
 * remembered position and the new one does not. When none of them has one, this
 * is a different aquarium, and its saved fish must not replay their entrance.
 */
export function isNewSinceLastVisit(
  id: string,
  aquariumFishIds: readonly string[],
  remembered: ReadonlyMap<string, SwimmingPosition>,
): boolean {
  return !remembered.has(id) && aquariumFishIds.some((other) => remembered.has(other));
}
