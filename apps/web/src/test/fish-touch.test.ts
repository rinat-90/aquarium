import { describe, expect, it } from 'vitest';
import { Aquarium, MAX_FOOD } from '@aquarium/aquarium-engine';

const STEP = 1 / 30;
const createTank = () => new Aquarium({ width: 16, height: 10, depth: 10 });
const ids = Array.from({ length: 40 }, (_, index) => `fish-${index}`);
const shyId = ids.find((id) => createTank().isShy(id))!;
const braveId = ids.find((id) => !createTank().isShy(id))!;

const run = (aquarium: Aquarium, seconds: number, each?: () => void) => {
  for (let time = 0; time < seconds; time += STEP) {
    aquarium.update(STEP);
    each?.();
  }
};

describe('touching a fish', () => {
  it('finds both shy and brave fish', () => {
    const shy = ids.filter((id) => createTank().isShy(id)).length;
    expect(shy).toBeGreaterThan(10);
    expect(shy).toBeLessThan(30);
  });

  it('makes a shy fish dart away and then calm down', () => {
    const aquarium = createTank();
    const fish = aquarium.createFish(shyId);
    fish.position = { x: 1, y: 0, z: 0 };
    aquarium.touchFish(shyId);
    run(aquarium, 1);
    expect(Math.hypot(fish.position.x - 1, fish.position.y, fish.position.z)).toBeGreaterThan(1.5);
    run(aquarium, 1);
    expect(fish.behavior).toBe('wandering');
  });

  it('brings a brave fish to the glass for a moment', () => {
    const aquarium = createTank();
    const fish = aquarium.createFish(braveId);
    fish.position = { x: 5, y: 1, z: -4 };
    aquarium.touchFish(braveId);
    let closest = -Infinity;
    run(aquarium, 9.1, () => (closest = Math.max(closest, fish.position.z)));
    expect(closest).toBeGreaterThan(2.4);
    expect(fish.behavior).toBe('wandering');
  });

  it('lets a touched fish eat again afterwards', () => {
    const aquarium = createTank();
    aquarium.createFish(shyId);
    aquarium.addFood({ id: 'food', position: { x: 0, y: 0, z: 0 } });
    aquarium.update(STEP);
    aquarium.touchFish(shyId);
    run(aquarium, 30);
    expect(aquarium.getFood()).toHaveLength(0);
  });

  it('ignores a fish that is not there', () => {
    expect(() => createTank().touchFish('gone')).not.toThrow();
  });
});

it('keeps only the newest food when children tap fast', () => {
  const aquarium = createTank();
  for (let index = 0; index < MAX_FOOD + 5; index++) {
    aquarium.addFood({ id: `${index}`, position: { x: 0, y: 0, z: 0 } });
  }
  const left = aquarium.getFood().map((food) => food.id);
  expect(left).toHaveLength(MAX_FOOD);
  expect(left[0]).toBe('5');
});
