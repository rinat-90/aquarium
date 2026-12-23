import type { SwimArea } from '@aquarium/aquarium-engine';

export type SwimmingPosition = { x: number; y: number; z: number };

// Stable, inexpensive distribution for fish restored with an aquarium.
// New additions retain the engine's center spawn and welcome animation.
// They fill the visible water, so none of them starts at the edge of the screen.
export function restoredFishPosition(
  id: string,
  index: number,
  getSwimArea: (z: number) => SwimArea,
): SwimmingPosition {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  }
  const fraction = (value: number) => (value >>> 0) / 4294967296;
  const angle = index * 2.399963229728653 + fraction(hash) * 0.6;
  const radius = Math.sqrt((index + 0.5) / (index + 1.5));
  const z = Math.sin(angle) * radius * 3.4;
  const area = getSwimArea(z);
  const across = 0.5 + Math.cos(angle) * radius * 0.46;
  // Golden-ratio steps put neighbors in the list at clearly different heights.
  const up = 0.04 + ((index * 0.618034 + 0.3 + fraction(hash) * 0.2) % 1) * 0.92;
  return {
    x: area.minX + across * (area.maxX - area.minX),
    y: area.minY + up * (area.maxY - area.minY),
    z,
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
