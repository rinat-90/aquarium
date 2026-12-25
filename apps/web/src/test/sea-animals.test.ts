import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Aquarium, toEngineSpecies, type FishSpecies } from '@aquarium/aquarium-engine';
import { createThreeModelFish } from '../components/Aquarium3D/ThreeModelFish';
import { createFishModel } from '../components/Fish3D/createFishModel';
import { FISH_SPECIES_LIST } from '../config/fishSpecies';

const ANIMALS = [
  'turtle',
  'jellyfish',
  'seahorse',
  'stingray',
  'octopus',
  'shark',
  'sea-dragon',
  'lionfish',
  'pufferfish',
] as const;

beforeAll(() => {
  // jsdom has no canvas, and nothing is painted here.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    {} as unknown as RenderingContext,
  );
});
afterAll(() => vi.restoreAllMocks());

describe.each(ANIMALS)('the %s', (species) => {
  it('has a clean body whose surface faces outwards', () => {
    const { fish } = createFishModel(species, '#ffffff', '#ffffff');
    const { geometry } = fish.body;
    for (const name of ['position', 'normal', 'uv']) {
      expect(Array.from(geometry.getAttribute(name).array).every(Number.isFinite)).toBe(true);
    }
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const index = geometry.getIndex()!;
    const [a, b, c, n] = Array.from({ length: 4 }, () => new THREE.Vector3());
    let agree = 0;
    let all = 0;
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(position, index.getX(i));
      b.fromBufferAttribute(position, index.getX(i + 1)).sub(a);
      c.fromBufferAttribute(position, index.getX(i + 2)).sub(a);
      n.fromBufferAttribute(normal, index.getX(i));
      const facing = b.cross(c).dot(n);
      if (Math.abs(facing) < 1e-9) continue;
      all += 1;
      if (facing > 0) agree += 1;
    }
    expect(agree / all).toBeGreaterThan(0.97);
    fish.dispose();
  });

  it('paints the other side at the mirrored spot', () => {
    const { fish } = createFishModel(species, '#ffffff', '#ffffff');
    const position = fish.body.geometry.getAttribute('position');
    const uv = fish.body.geometry.getAttribute('uv');
    const flat = fish.mirrorPaint === 'horizontal';
    const spots = new Map<string, number>();
    const key = (u: number, v: number) => `${u.toFixed(3)} ${v.toFixed(3)}`;
    for (let i = 0; i < uv.count; i += 1) spots.set(key(uv.getX(i), uv.getY(i)), i);
    let pairs = 0;
    for (let i = 0; i < uv.count; i += 7) {
      const [u, v] = [uv.getX(i), uv.getY(i)];
      const other = spots.get(flat ? key(1 - u, v) : key(u, 1 - v));
      if (other === undefined) continue;
      pairs += 1;
      expect(position.getX(other)).toBeCloseTo(position.getX(i), 1);
      expect(position.getZ(other)).toBeCloseTo(-position.getZ(i), 1);
    }
    expect(pairs).toBeGreaterThan(100);
    fish.dispose();
  });

  it('finds its food', () => {
    expect(toEngineSpecies(species)).toBe(species);
    const tank = new Aquarium({ width: 16, height: 10, depth: 10 });
    const fish = tank.createFish('hungry', 1, species);
    fish.position = { x: 0, y: 0, z: 0 };
    tank.addFood({ id: 'food', position: { x: 2, y: 0, z: 0 } });
    let ate = false;
    for (let i = 0; i < 600 && !ate; i += 1) {
      tank.update(1 / 30);
      ate = tank.getFood().length === 0 && fish.behavior === 'wandering';
    }
    expect(ate).toBe(true);
    expect(fish.position.x).toBeGreaterThan(1);
  });
});

// A shark is about as fast as the fish, so chance decides which of them gets farther.
describe.each(ANIMALS.filter((species) => species !== 'shark'))('the %s', (species) => {
  it('swims slower than a fish', () => {
    const cruise = (kind: FishSpecies) => {
      const tank = new Aquarium({ width: 16, height: 10, depth: 10 });
      const fish = tank.createFish('same-fish', 1, kind);
      fish.speed = 1;
      let way = 0;
      for (let i = 0; i < 1800; i += 1) {
        tank.update(1 / 30);
        way += Math.hypot(fish.velocity.x, fish.velocity.y, fish.velocity.z);
      }
      return way;
    };
    expect(cruise(species)).toBeLessThan(cruise('basic'));
  });
});

describe('how sea animals turn', () => {
  it('leans a jellyfish to where it drifts, without turning it around', () => {
    const jelly = createThreeModelFish('#ffffff', '#ffffff', undefined, 1, 'jellyfish');
    for (let i = 0; i < 100; i += 1) jelly.update(i * 0.1, 1, 'left', 0, -0.6);
    expect(jelly.group.rotation.z).toBeGreaterThan(0.1);
    expect(Math.abs(jelly.group.rotation.y)).toBeLessThan(0.8);
    jelly.destroy();
  });

  it('keeps a stingray lower than other fish', () => {
    const heightOf = (kind: FishSpecies) => {
      let sum = 0;
      for (let n = 0; n < 6; n += 1) {
        const tank = new Aquarium({ width: 16, height: 10, depth: 10 });
        const fish = tank.createFish(`swimmer-${n}`, 1, kind);
        for (let i = 0; i < 3600; i += 1) {
          tank.update(1 / 30);
          if (i > 900) sum += fish.position.y;
        }
      }
      return sum / (6 * 2699);
    };
    expect(heightOf('stingray')).toBeLessThan(heightOf('basic') - 0.5);
  });

  it('shows the shell of a turtle on both ways', () => {
    for (const direction of ['left', 'right'] as const) {
      const turtle = createThreeModelFish('#ffffff', '#ffffff', undefined, 1, 'turtle');
      for (let i = 0; i < 100; i += 1) {
        turtle.update(i * 0.1, 1, direction, 0, direction === 'left' ? -1 : 1);
      }
      const back = new THREE.Vector3(0, 1, 0).applyEuler(turtle.group.rotation);
      expect(back.z).toBeGreaterThan(0.2);
      turtle.destroy();
    }
  });
});

describe('a pufferfish', () => {
  const makeTank = () => {
    const tank = new Aquarium({ width: 16, height: 10, depth: 10 });
    const puffer = tank.createFish('puffer', 1, 'pufferfish');
    const swim = (seconds: number) => {
      for (let i = 0; i < seconds * 30; i += 1) tank.update(1 / 30);
    };
    return { tank, puffer, swim };
  };

  it('blows itself up when it is touched, and calms down again', () => {
    const { tank, swim } = makeTank();
    swim(1);
    expect(tank.isPuffed('puffer')).toBe(false);
    tank.touchFish('puffer');
    swim(1);
    expect(tank.isPuffed('puffer')).toBe(true);
    swim(6);
    expect(tank.isPuffed('puffer')).toBe(false);
  });

  it('does so when a shark comes close, but not all the time', () => {
    const { tank, puffer, swim } = makeTank();
    const shark = tank.createFish('shark', 1, 'shark');
    const meet = () => {
      shark.position = { ...puffer.position, x: puffer.position.x + 1.5 };
      tank.update(1 / 30);
    };
    meet();
    expect(tank.isPuffed('puffer')).toBe(true);
    swim(7);
    meet();
    expect(tank.isPuffed('puffer')).toBe(false);
  });

  it('leaves other fish as they are', () => {
    const { tank, swim } = makeTank();
    tank.createFish('fish', 1, 'basic');
    tank.touchFish('fish');
    swim(1);
    expect(tank.isPuffed('fish')).toBe(false);
  });

  it('carries its fins and eyes along when it swells', () => {
    const { fish } = createFishModel('pufferfish', '#ffffff', '#ffffff');
    fish.group.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      const { position, aThorn } = part.geometry.attributes;
      expect(aThorn.count).toBe(position.count);
    });
    fish.dispose();
  });
});

it('has the three pictures of every kind', () => {
  for (const { id } of FISH_SPECIES_LIST) {
    for (const part of ['', '-body', '-fins']) {
      expect(existsSync(resolve(`public/fish-sprites/${id}${part}.webp`)), `${id}${part}`).toBe(
        true,
      );
    }
  }
});
