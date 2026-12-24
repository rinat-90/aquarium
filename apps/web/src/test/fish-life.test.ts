import { describe, expect, it } from 'vitest';
import { Aquarium } from '@aquarium/aquarium-engine';
import {
  CHARACTER_INFO,
  fishCharacter,
  type FishCharacter,
} from '@aquarium/aquarium-engine/character';
import { canGrow, growthScale, growthStage, nextMealAt } from '@aquarium/aquarium-engine/growth';

import { createFishGrowth } from '../components/Aquarium3D/fishGrowth';
import { growthNews, growthStory } from '../lib/fish-life';

const STEP = 1 / 30;
const ids = Array.from({ length: 300 }, (_, index) => `fish-${index}`);
const withCharacter = (character: FishCharacter) =>
  ids.filter((id) => fishCharacter(id) === character);

const createTank = () => new Aquarium({ width: 16, height: 10, depth: 10 });
const run = (aquarium: Aquarium, seconds: number, each?: () => void) => {
  for (let time = 0; time < seconds; time += STEP) {
    aquarium.update(STEP);
    each?.();
  }
};

describe('growing', () => {
  const now = new Date(2026, 11, 24, 12).getTime();
  const hoursAgo = (hours: number) => new Date(now - hours * 3_600_000).toISOString();

  it('grows from small to the size that was chosen, and no further', () => {
    const scales = [0, 1, 3, 7, 8, 30, 500].map(growthScale);
    expect(scales[0]).toBeLessThan(0.75);
    expect(scales).toEqual([...scales].sort((a, b) => a - b));
    expect(growthScale(8)).toBe(1);
    expect(growthScale(500)).toBe(1);
  });

  it('shows a fish without a history at its full size', () => {
    expect(growthScale(undefined)).toBe(1);
    expect(canGrow({}, now)).toBe(false);
    expect(growthStory({}, now)).toBeNull();
  });

  it('names the stages', () => {
    expect([0, 2, 3, 8, 29, 30].map((meals) => growthStage(meals).id)).toEqual([
      'baby',
      'baby',
      'young',
      'grown',
      'grown',
      'old-friend',
    ]);
  });

  it('counts one meal a day', () => {
    expect(canGrow({ meals: 0, lastMealAt: null }, now)).toBe(true);
    expect(canGrow({ meals: 1, lastMealAt: hoursAgo(5) }, now)).toBe(false);
    expect(canGrow({ meals: 1, lastMealAt: hoursAgo(16) }, now)).toBe(true);
    expect(canGrow({ meals: 8, lastMealAt: hoursAgo(20) }, now)).toBe(false);
    expect(nextMealAt({ lastMealAt: hoursAgo(5) }, now)?.getTime()).toBe(now + 11 * 3_600_000);
  });

  it('says what a fish needs next', () => {
    expect(growthStory({ meals: 2, lastMealAt: hoursAgo(20) }, now)).toMatchObject({
      stage: 'Baby',
      text: '1 more day of food and it is a young fish.',
    });
    expect(growthStory({ meals: 4, lastMealAt: hoursAgo(1) }, now)).toMatchObject({
      stage: 'Young',
      progress: 0.2,
      text: '4 more days of food and it is grown up. It ate today, so feed it again tomorrow.',
    });
    // Fed the evening before: it can grow again later today.
    expect(growthStory({ meals: 4, lastMealAt: hoursAgo(14) }, now)?.text).toContain('again after');
    expect(growthStory({ meals: 31, lastMealAt: null }, now)?.progress).toBeNull();
  });

  it('waits for a bite and then grows smoothly', () => {
    const growth = createFishGrowth(0.7);
    growth.growTo(0.8);
    expect(growth.update(1, false)).toBeNull();
    expect(growth.scale()).toBe(0.7);
    expect(growth.update(STEP, true)).toBe('started');
    for (let time = 0; time < 3; time += STEP) growth.update(STEP, false);
    expect(growth.scale()).toBe(0.8);
    expect(growth.isGrowing()).toBe(false);
  });

  it('grows even when the others ate all the food', () => {
    const growth = createFishGrowth(0.7);
    growth.growTo(0.8);
    for (let time = 0; time < 13; time += STEP) growth.update(STEP, false);
    expect(growth.scale()).toBe(0.8);
  });
});

describe('news about growing', () => {
  const fish = (id: string, meals?: number) => ({ id, name: id, meals });

  it('is told only when a fish reaches a new stage', () => {
    expect(growthNews([fish('Bo', 3)], [fish('Bo', 4)])).toBeNull();
    expect(growthNews([], [fish('Bo', 8)])).toBeNull();
    expect(growthNews([fish('Bo')], [fish('Bo', 8)])).toBeNull();
    expect(growthNews([fish('Bo', 7)], [fish('Bo', 8)])).toEqual({
      title: 'Bo',
      text: 'is grown up now',
    });
  });

  it('puts fish together and prefers the greatest news', () => {
    const before = [fish('A', 2), fish('B', 7), fish('C', 7)];
    const after = [fish('A', 3), fish('B', 8), fish('C', 8)];
    expect(growthNews(before, after)).toEqual({ title: 'B and C', text: 'are grown up now' });
  });
});

describe('character', () => {
  it('gives every character to some fish', () => {
    for (const character of Object.keys(CHARACTER_INFO) as FishCharacter[]) {
      expect(withCharacter(character).length).toBeGreaterThan(20);
    }
  });

  it('keeps shy fish behind brave ones', () => {
    const aquarium = createTank();
    const shy = withCharacter('shy').slice(0, 4);
    const brave = withCharacter('brave').slice(0, 4);
    for (const id of [...shy, ...brave]) aquarium.createFish(id);
    const depth = { shy: 0, brave: 0 };
    run(aquarium, 120, () => {
      for (const { id, position } of aquarium.getFish()) {
        depth[shy.includes(id) ? 'shy' : 'brave'] += position.z;
      }
    });
    expect(depth.brave / 120 / 30 / 4 - depth.shy / 120 / 30 / 4).toBeGreaterThan(1.5);
  });

  it('lets a playful fish chase another one, which then darts away', () => {
    const aquarium = createTank();
    const [playful] = withCharacter('playful');
    const [dreamy] = withCharacter('dreamy');
    aquarium.createFish(playful);
    aquarium.createFish(dreamy);
    const seen = new Set<string>();
    run(aquarium, 240, () => {
      for (const { id, behavior } of aquarium.getFish()) seen.add(`${id} ${behavior}`);
    });
    expect(seen).toContain(`${playful} chasing`);
    expect(seen).toContain(`${dreamy} startled`);
  });

  it('brings a playful fish back after it ran away', () => {
    const aquarium = createTank();
    const [playful] = withCharacter('playful');
    const fish = aquarium.createFish(playful);
    aquarium.touchFish(playful);
    expect(fish.behavior).toBe('startled');
    run(aquarium, 2);
    expect(fish.behavior).toBe('greeting');
    run(aquarium, 9.1);
    expect(fish.behavior).toBe('wandering');
  });

  it('makes a curious fish visit the glass on its own, but not in the evening', () => {
    const visits = (calm: number) => {
      const aquarium = createTank();
      const fish = aquarium.createFish(withCharacter('curious')[0]);
      aquarium.setCalm(calm);
      let greeted = false;
      run(aquarium, 60, () => (greeted ||= fish.behavior === 'greeting'));
      return greeted;
    };
    expect(visits(0)).toBe(true);
    expect(visits(1)).toBe(false);
  });

  it('gives a single pellet to the snack lover, not to the shy fish', () => {
    const aquarium = createTank();
    const shy = aquarium.createFish(withCharacter('shy')[0]);
    const foodie = aquarium.createFish(withCharacter('foodie')[0]);
    aquarium.addFood({ id: 'food', position: { x: 0, y: 0, z: 0 } });
    aquarium.update(STEP);
    expect(foodie.behavior).toBe('seeking-food');
    expect(shy.behavior).toBe('wandering');
  });
});
