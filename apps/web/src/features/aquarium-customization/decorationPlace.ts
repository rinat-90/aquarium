import { DECORATION_REGISTRY } from './decorationRegistry';
import type { AquariumDecorationAssetId, AquariumDecorationInstance } from './types';

/** Where a decoration stands: x from left to right, depth from the back (0) to the glass (1). */
export type DecorationPlace = Pick<AquariumDecorationInstance, 'x' | 'depth'>;

type Placed = DecorationPlace & { assetId: AquariumDecorationAssetId; scale: number };

/** The middle of the tank, where every decoration stood before people could choose. */
export const MIDDLE_DEPTH = 0.5;

/** How far from the middle the farthest and the nearest objects stand. */
export const FARTHEST_Z = 2.4;
export const NEAREST_Z = 1.8;

/** No decoration comes closer to the glass than this, so it does not hide the fish. */
const FRONT_LIMIT_Z = 3.4;

const SIDE_MARGIN = 0.06;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round = (value: number) => Number(value.toFixed(3));

export function depthToZ(depth: number): number {
  const nearness = (depth - MIDDLE_DEPTH) * 2;
  return nearness * (nearness > 0 ? NEAREST_Z : FARTHEST_Z);
}

/** Large decorations stop earlier. The middle is always allowed. */
export function nearestDepth({ assetId, scale }: Pick<Placed, 'assetId' | 'scale'>): number {
  const z = clamp(FRONT_LIMIT_Z - DECORATION_REGISTRY[assetId].reach * scale, 0, NEAREST_Z);
  return MIDDLE_DEPTH + z / NEAREST_Z / 2;
}

/** The place a decoration really gets, also when its size changed after it was put there. */
export function fitPlace(decoration: Placed): DecorationPlace {
  return {
    x: clamp(decoration.x, SIDE_MARGIN, 1 - SIDE_MARGIN),
    depth: clamp(decoration.depth, 0, nearestDepth(decoration)),
  };
}

export function shiftPlace(decoration: Placed, by: Partial<DecorationPlace>): DecorationPlace {
  const from = fitPlace(decoration);
  const next = fitPlace({
    ...decoration,
    x: from.x + (by.x ?? 0),
    depth: from.depth + (by.depth ?? 0),
  });
  return { x: round(next.x), depth: round(next.depth) };
}

/** A finger that only taps still moves a little. */
const TAP_PIXELS = 6;
/** Moving sideways is never quite level, and should not change the depth. */
const LEVEL_PIXELS = 12;

/**
 * How far a drag moves a decoration, or null while it may still be a tap.
 * Up is farther away. In the front half, the decoration stays under the finger.
 */
export function dragShift(
  pixels: { x: number; y: number },
  screen: { width: number; height: number },
): DecorationPlace | null {
  if (Math.hypot(pixels.x, pixels.y) < TAP_PIXELS) return null;
  const vertical = Math.sign(pixels.y) * Math.max(0, Math.abs(pixels.y) - LEVEL_PIXELS);
  return {
    x: pixels.x / screen.width,
    depth: vertical / Math.max(screen.height * 0.18, 110),
  };
}

const FREE_PLACES: DecorationPlace[] = [0.5, 0.25, 0.75].flatMap((depth) =>
  [0.5, 0.34, 0.66, 0.2, 0.8, 0.1, 0.9].map((x) => ({ x, depth })),
);

/** A spot for a new decoration, away from the ones that are already there. */
export function findFreePlace(
  added: Pick<Placed, 'assetId' | 'scale'>,
  others: readonly Placed[],
): DecorationPlace {
  const reachOf = ({ assetId, scale }: Pick<Placed, 'assetId' | 'scale'>) =>
    DECORATION_REGISTRY[assetId].reach * scale;
  const TANK_WIDTH = 14;

  let best = FREE_PLACES[0];
  let bestGap = -Infinity;
  for (const place of FREE_PLACES) {
    const spot = fitPlace({ ...added, ...place });
    let gap = Infinity;
    for (const other of others) {
      const taken = fitPlace(other);
      const distance = Math.hypot(
        (spot.x - taken.x) * TANK_WIDTH,
        depthToZ(spot.depth) - depthToZ(taken.depth),
      );
      gap = Math.min(gap, distance - (reachOf(added) + reachOf(other)) * 0.8);
    }
    if (gap >= 0) return spot;
    if (gap > bestGap) {
      best = spot;
      bestGap = gap;
    }
  }
  return best;
}
