import { describe, expect, it } from 'vitest';
import { createReefGeometry } from '../components/Aquarium3D/reef/reefObjects';
import {
  depthToZ,
  dragShift,
  findFreePlace,
  fitPlace,
  nearestDepth,
  shiftPlace,
} from '../features/aquarium-customization/decorationPlace';
import { DECORATION_CATALOG } from '../features/aquarium-customization/decorationRegistry';

const coral = { assetId: 'coral', scale: 1, x: 0.5, depth: 0.5 } as const;
const ship = { assetId: 'shipwreck', scale: 1.6, x: 0.5, depth: 0.5 } as const;

describe('where decorations stand', () => {
  it('leaves everything that was never moved in the middle, whatever its size', () => {
    for (const { id } of DECORATION_CATALOG) {
      const place = fitPlace({ assetId: id, scale: 2, x: 0.3, depth: 0.5 });
      expect(place).toEqual({ x: 0.3, depth: 0.5 });
      expect(depthToZ(place.depth)).toBe(0);
    }
  });

  it('lets small decorations come to the front, and keeps large ones back', () => {
    expect(nearestDepth(coral)).toBe(1);
    expect(nearestDepth({ ...ship, scale: 1 })).toBeLessThan(0.9);
    expect(nearestDepth(ship)).toBe(0.5);
    // Made bigger at the front: it steps back.
    expect(fitPlace({ ...ship, depth: 1 }).depth).toBe(0.5);
  });

  it('moves back from the edge at the first press', () => {
    const stuck = { ...ship, depth: 1 };
    expect(shiftPlace(stuck, { depth: 0.1 }).depth).toBe(0.5);
    expect(shiftPlace(stuck, { depth: -0.1 }).depth).toBe(0.4);
    expect(shiftPlace({ ...coral, depth: 0.05 }, { depth: -0.1 }).depth).toBe(0);
    expect(shiftPlace({ ...coral, x: 0.92 }, { x: 0.05 }).x).toBe(0.94);
  });

  it('knows the size of every decoration', () => {
    for (const { id, defaultColor, reach } of DECORATION_CATALOG) {
      for (const seed of ['a', 'b', 'c']) {
        const geometry = createReefGeometry(id, defaultColor, seed, 0.6);
        const { array, count } = geometry.attributes.position;
        let largest = 0;
        for (let i = 0; i < count; i += 1) {
          const [x, y, z] = [array[i * 3], array[i * 3 + 1], array[i * 3 + 2]];
          largest = Math.max(largest, Math.hypot(x, z), y / 2);
        }
        expect(largest, id).toBeLessThanOrEqual(reach + 0.05);
        geometry.dispose();
      }
    }
  });
});

describe('dragging a decoration', () => {
  const screen = { width: 1000, height: 800 };

  it('does nothing for a tap', () => {
    expect(dragShift({ x: 3, y: -4 }, screen)).toBeNull();
  });

  it('keeps the depth when the finger goes sideways', () => {
    expect(dragShift({ x: 200, y: 10 }, screen)).toEqual({ x: 0.2, depth: 0 });
  });

  it('goes away from the glass on the way up, and closer on the way down', () => {
    expect(dragShift({ x: 0, y: -60 }, screen)!.depth).toBeLessThan(-0.2);
    expect(dragShift({ x: 0, y: 60 }, screen)!.depth).toBeGreaterThan(0.2);
  });
});

describe('adding a decoration', () => {
  it('starts in the middle and then finds free sand', () => {
    const placed: { assetId: 'coral'; scale: number; x: number; depth: number }[] = [];
    for (let i = 0; i < 6; i += 1) {
      placed.push({ assetId: 'coral', scale: 1, ...findFreePlace(coral, placed) });
    }
    expect(placed[0]).toMatchObject({ x: 0.5, depth: 0.5 });
    expect(new Set(placed.map(({ x, depth }) => `${x} ${depth}`)).size).toBe(6);
  });

  it('still finds a place in a full aquarium', () => {
    const full = Array.from({ length: 29 }, () => ship);
    expect(findFreePlace(coral, full).x).toBeGreaterThan(0);
  });
});
