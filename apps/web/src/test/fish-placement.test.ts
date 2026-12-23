import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Aquarium } from '@aquarium/aquarium-engine';
import { isNewSinceLastVisit, restoredFishPosition } from '../components/Aquarium3D/fishPlacement';
import { getVisibleWater } from '../components/Aquarium3D/visibleWater';

const ids = Array.from({ length: 200 }, (_, index) => `fish-${index}`);

const createTank = (aspect: number) => {
  const camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 100);
  camera.position.set(0, 2, 12);
  camera.lookAt(0, 0, 0);
  const aquarium = new Aquarium({ width: 16, height: 10, depth: 10 });
  aquarium.setVisibleWater(...getVisibleWater(camera, 10));
  return { aquarium, camera };
};

const onScreen = (camera: THREE.Camera, { x, y, z }: { x: number; y: number; z: number }) => {
  const point = new THREE.Vector3(x, y, z).project(camera);
  return { x: point.x / 2 + 0.5, fromTop: 0.5 - point.y / 2 };
};

describe('restoredFishPosition', () => {
  const { aquarium, camera } = createTank(16 / 9);
  const place = (id: string, index: number) =>
    restoredFishPosition(id, index, (z) => aquarium.getSwimArea(z));

  it('spreads fish from the surface to the sand', () => {
    const heights = ids.map((id, index) => onScreen(camera, place(id, index)).fromTop);
    const share = (test: (fromTop: number) => boolean) =>
      heights.filter(test).length / heights.length;
    expect(share((fromTop) => fromTop < 0.33)).toBeGreaterThan(0.2);
    expect(share((fromTop) => fromTop > 0.6)).toBeGreaterThan(0.2);
  });

  it('is stable for the same fish', () => {
    expect(place('a', 3)).toEqual(place('a', 3));
  });
});

describe('swimming depth', () => {
  it.each([
    ['a TV', 16 / 9],
    ['an upright phone', 0.5],
  ])('keeps every fish on screen and above the sand on %s', (_, aspect) => {
    const { aquarium, camera } = createTank(aspect);
    for (const id of ids.slice(0, 30)) aquarium.createFish(id, 1, 'basic');

    for (let frame = 0; frame < 60 * 40; frame++) {
      aquarium.update(1 / 30);
      if (frame % 30) continue;
      for (const fish of aquarium.getFish()) {
        const { x, fromTop } = onScreen(camera, fish.position);
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(1);
        expect(fromTop).toBeGreaterThan(0.07);
        expect(fromTop).toBeLessThan(0.93);
      }
    }
  });

  it('lets big fish reach food on the floor', () => {
    const { aquarium } = createTank(16 / 9);
    const fish = aquarium.createFish('big', 1.4, 'basic');
    for (const z of [-4, 0, 4]) {
      aquarium.addFood({ id: `food${z}`, position: { x: 0, y: -9, z } });
      for (let frame = 0; frame < 60 * 60 && aquarium.getFood().length; frame++) {
        aquarium.update(1 / 60);
      }
      // Food nobody can reach is dropped too, so check that the fish is chewing.
      aquarium.update(1 / 60);
      expect(aquarium.getNibbleProgress(fish.id)).toBeGreaterThan(0);
    }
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
