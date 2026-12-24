import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Aquarium, type RestingPlaces } from '@aquarium/aquarium-engine';
import { fishCharacter, type FishCharacter } from '@aquarium/aquarium-engine/character';

import {
  createRestingPlaceFinder,
  findRestingPlaces,
  getSandPoint,
} from '../components/Aquarium3D/environment/restingPlaces';

const STEP = 1 / 30;
const idWith = (character: FishCharacter) =>
  Array.from({ length: 200 }, (_, index) => `pet-${index}`).find(
    (id) => fishCharacter(id) === character,
  )!;

const ROCK = { hidden: { x: 3, y: -4.6, z: -3 }, peek: { x: 4.2, y: -4.6, z: -3 } };
const SAND = { x: -2, y: -4, z: 1.4 };
const PLACES: RestingPlaces = { hiding: [ROCK], sand: [SAND] };

const createTank = (places: RestingPlaces = PLACES) => {
  const aquarium = new Aquarium({ width: 16, height: 10, depth: 10 });
  aquarium.setRestingPlaces(places);
  return aquarium;
};
const run = (aquarium: Aquarium, seconds: number, each?: () => void) => {
  for (let time = 0; time < seconds; time += STEP) {
    aquarium.update(STEP);
    each?.();
  }
};
const distance = (a: THREE.Vector3Like, b: THREE.Vector3Like) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// Swimming is random. The same numbers every time keep chance out of these tests.
beforeEach(() => {
  let seed = 7;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  });
});
afterEach(() => vi.restoreAllMocks());

describe('an octopus', () => {
  it('hides, looks out twice and swims on without a jump', () => {
    const aquarium = createTank();
    const octopus = aquarium.createFish(idWith('brave'), 1, 'octopus');
    const seen: string[] = [];
    let last = { ...octopus.position };
    run(aquarium, 60, () => {
      expect(distance(last, octopus.position)).toBeLessThan(0.1);
      last = { ...octopus.position };
      let now = octopus.behavior === 'hiding' ? 'on the way' : 'wandering';
      if (aquarium.isSettled(octopus.id)) {
        now = Math.abs(octopus.position.x - ROCK.hidden.x) < 0.3 ? 'hidden' : 'peeks';
        if (now === 'peeks') expect(octopus.direction).toBe('right');
      }
      if (now !== 'on the way' && now !== seen.at(-1)) seen.push(now);
    });
    expect(seen.slice(0, 7)).toEqual([
      'wandering',
      'peeks',
      'hidden',
      'peeks',
      'hidden',
      'peeks',
      'wandering',
    ]);
    expect(octopus.position.y).toBeGreaterThanOrEqual(
      aquarium.getSwimArea(octopus.position.z, 1).minY - 0.01,
    );
  });

  it('sits on the sand where there is nothing to hide behind', () => {
    const aquarium = createTank({ hiding: [], sand: [SAND] });
    const octopus = aquarium.createFish(idWith('brave'), 1, 'octopus');
    let sat = false;
    run(aquarium, 40, () => (sat ||= aquarium.isSettled(octopus.id)));
    expect(sat).toBe(true);
  });

  it('just swims in a tank without any place', () => {
    const aquarium = createTank({ hiding: [], sand: [] });
    const octopus = aquarium.createFish(idWith('brave'), 1, 'octopus');
    run(aquarium, 60, () => expect(['hiding', 'resting']).not.toContain(octopus.behavior));
  });

  it('comes out for food', () => {
    const aquarium = createTank();
    const octopus = aquarium.createFish(idWith('brave'), 1, 'octopus');
    for (let time = 0; time < 40 && !aquarium.isSettled(octopus.id); time += STEP) {
      aquarium.update(STEP);
    }
    aquarium.addFood({ id: 'food', position: { x: 0, y: 1, z: 0 } });
    aquarium.update(STEP);
    expect(octopus.behavior).toBe('seeking-food');
    run(aquarium, 25);
    expect(aquarium.getFood()).toEqual([]);
  });

  it('slips away from a touch if it is shy, and comes out if it is brave', () => {
    const aquarium = createTank();
    const shy = aquarium.createFish(idWith('shy'), 1, 'octopus');
    aquarium.touchFish(shy.id);
    expect(shy.behavior).toBe('hiding');
    const brave = aquarium.createFish(idWith('brave'), 1, 'octopus');
    aquarium.touchFish(brave.id);
    expect(brave.behavior).toBe('greeting');
  });

  it('hides when a shark comes by', () => {
    const aquarium = createTank();
    const octopus = aquarium.createFish(idWith('brave'), 1, 'octopus');
    const shark = aquarium.createFish('shark', 1, 'shark');
    Object.assign(octopus.position, { x: 0, y: 0, z: 0 });
    Object.assign(shark.position, { x: -2.5, y: 0, z: 0 });
    run(aquarium, 0.1);
    expect(octopus.behavior).toBe('hiding');
  });

  it('does not share its place, and leaves when the decoration is taken away', () => {
    const aquarium = createTank({ hiding: [ROCK], sand: [] });
    const [first, second] = [idWith('shy'), idWith('playful')].map((id) =>
      aquarium.createFish(id, 1, 'octopus'),
    );
    aquarium.touchFish(first.id);
    aquarium.touchFish(second.id);
    expect([first.behavior, second.behavior]).toEqual(['hiding', 'startled']);
    aquarium.setRestingPlaces({ hiding: [], sand: [] });
    expect(first.behavior).toBe('wandering');
  });
});

describe('a stingray', () => {
  it('lies still on the sand for a while', () => {
    const aquarium = createTank();
    const ray = aquarium.createFish(idWith('brave'), 1, 'stingray');
    let still = 0;
    run(aquarium, 40, () => {
      if (!aquarium.isSettled(ray.id)) return;
      still += STEP;
      expect(distance(ray.position, SAND)).toBeLessThan(0.35);
    });
    expect(still).toBeGreaterThan(11);
    expect(ray.behavior).toBe('wandering');
  });
});

describe('a shark', () => {
  /** A shark swims to a fish that waits in its path. */
  const meet = (kind: 'shark' | 'basic') => {
    const aquarium = createTank();
    const big = aquarium.createFish(idWith('brave'), 1, kind);
    const small = aquarium.createFish(idWith('foodie'), 1, 'guppy');
    Object.assign(big.position, { x: -4, y: 0, z: 0 });
    Object.assign(small.position, { x: 0, y: 0.1, z: 0 });
    let nearest = Infinity;
    const behaviors = new Set<string>();
    run(aquarium, 14, () => {
      big.target = { x: 6, y: 0, z: 0 };
      small.target = { x: -6, y: 0.1, z: 0 };
      nearest = Math.min(nearest, distance(big.position, small.position));
      behaviors.add(small.behavior);
    });
    return { nearest, behaviors: [...behaviors], drift: Math.abs(big.position.y) };
  };

  it('gets more room than another fish, and nobody takes fright', () => {
    const [shark, other] = [meet('shark'), meet('basic')];
    expect(shark.nearest).toBeGreaterThan(1.4);
    expect(shark.nearest).toBeGreaterThan(other.nearest);
    expect(shark.behaviors).toEqual(['wandering']);
    expect(shark.drift).toBeLessThan(0.2);
  });

  it('chases nobody and is chased by nobody', () => {
    for (const [playful, other] of [
      ['shark', 'guppy'],
      ['guppy', 'shark'],
    ] as const) {
      const tank = createTank();
      const player = tank.createFish(idWith('playful'), 1, playful);
      tank.createFish(idWith('brave'), 1, other);
      run(tank, 90, () => expect(player.behavior).not.toBe('chasing'));
    }
  });
});

describe('places in the aquarium', () => {
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 100);
  camera.position.set(0, 2, 12);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();

  const block = (screenX: number, width: number, height: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, 1));
    mesh.position.copy(getSandPoint(camera, screenX, 0));
    mesh.position.y += height / 2;
    return mesh;
  };

  it('are behind something as wide as an octopus, with a way to look out', () => {
    const { hiding } = findRestingPlaces(camera, [block(0.5, 2.4, 2.4)], 1);
    expect(hiding.length).toBeGreaterThan(0);
    for (const { hidden, peek } of hiding) {
      expect(hidden.z).toBeLessThan(-1);
      expect(Math.abs(hidden.x)).toBeLessThan(1.2);
      expect(Math.abs(peek.x)).toBeGreaterThan(Math.abs(hidden.x));
    }
  });

  it('are not behind something thin or low', () => {
    expect(findRestingPlaces(camera, [block(0.5, 0.3, 3)], 1).hiding).toEqual([]);
    expect(findRestingPlaces(camera, [block(0.5, 2.4, 0.4)], 1).hiding).toEqual([]);
  });

  it('are on free sand', () => {
    const all = findRestingPlaces(camera, [], 1).sand;
    const { sand } = findRestingPlaces(camera, [block(0.5, 2.4, 2.4)], 1);
    expect(sand.length).toBeGreaterThan(3);
    expect(sand.length).toBeLessThan(all.length);
  });

  it('are looked for only when needed, and once after things moved', () => {
    const find = vi.fn(() => PLACES);
    const tell = vi.fn();
    const finder = createRestingPlaceFinder(find, tell);
    const wait = (version: number, size: number) => {
      for (let time = 0; time < 1; time += STEP) finder.update(STEP, version, size);
    };
    wait(1, 0);
    expect(find).not.toHaveBeenCalled();
    wait(1, 1);
    // Somebody drags a rock: every frame is a new layout.
    for (let version = 2; version < 40; version++) finder.update(STEP, version, 1);
    expect(find).toHaveBeenCalledTimes(1);
    wait(40, 1);
    expect(find).toHaveBeenCalledTimes(2);
    expect(tell).toHaveBeenLastCalledWith(PLACES);
  });
});
