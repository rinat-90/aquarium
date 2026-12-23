import { describe, expect, it } from 'vitest';
import { Aquarium } from '@aquarium/aquarium-engine';
import { isNewSinceLastVisit, restoredFishPosition } from '../components/Aquarium3D/fishPlacement';

const ids = Array.from({ length: 200 }, (_, index) => `fish-${index}`);

describe('restoredFishPosition', () => {
  it('spreads fish through the tank instead of stacking them at the surface', () => {
    const heights = ids.map((id, index) => {
      const aquarium = new Aquarium({ width: 16, height: 10, depth: 10 });
      const fish = aquarium.createFish(id, 1, 'basic');
      Object.assign(fish.position, restoredFishPosition(id, index));
      aquarium.update(1 / 60);
      return fish.position.y;
    });

    const share = (test: (y: number) => boolean) => heights.filter(test).length / heights.length;
    expect(share((y) => y > 3.2)).toBe(0);
    expect(share((y) => y > 1)).toBeGreaterThan(0.2);
    expect(share((y) => y < -1)).toBeGreaterThan(0.2);
  });

  it('is stable for the same fish', () => {
    expect(restoredFishPosition('a', 3)).toEqual(restoredFishPosition('a', 3));
  });
});

describe('isNewSinceLastVisit', () => {
  const remembered = new Map([['old', { x: 0, y: 0, z: 0 }]]);

  it('welcomes a fish added to an aquarium that was just on screen', () => {
    expect(isNewSinceLastVisit('new', ['old', 'new'], remembered)).toBe(true);
    expect(isNewSinceLastVisit('old', ['old', 'new'], remembered)).toBe(false);
  });

  it('does not welcome the saved fish of a different aquarium', () => {
    expect(isNewSinceLastVisit('b1', ['b1', 'b2'], remembered)).toBe(false);
  });

  it('does not welcome anyone on a fresh page load', () => {
    expect(isNewSinceLastVisit('a', ['a'], new Map())).toBe(false);
  });
});
