import { describe, expect, it } from 'vitest';
import {
  createGraphicsQualityController,
  DEFAULT_GRAPHICS_LEVEL,
  GRAPHICS_LEVELS,
} from '../components/Aquarium3D/createGraphicsQualityController';

const lowest = GRAPHICS_LEVELS.length - 1;

function run(
  controller: ReturnType<typeof createGraphicsQualityController>,
  fps: number,
  seconds: number,
) {
  for (let frame = 0; frame < fps * seconds; frame += 1) controller.update(1 / fps);
  return controller.getLevel();
}

describe('graphics quality controller', () => {
  it('starts sharp instead of blurry', () => {
    const level = GRAPHICS_LEVELS[createGraphicsQualityController().getLevel()];
    expect(level.quality).toBe('high');
    expect(level.maxPixelRatio).toBeGreaterThanOrEqual(1);
  });

  it('steps down within seconds on a slow device and stops at the lowest level', () => {
    const controller = createGraphicsQualityController();
    expect(run(controller, 20, 4)).toBe(DEFAULT_GRAPHICS_LEVEL + 1);
    expect(run(controller, 20, 60)).toBe(lowest);
  });

  it('recovers from one slow start', () => {
    const controller = createGraphicsQualityController();
    run(controller, 20, 4);
    expect(run(controller, 60, 12)).toBe(DEFAULT_GRAPHICS_LEVEL);
  });

  it('gives up on a level that was too slow twice', () => {
    const controller = createGraphicsQualityController();
    run(controller, 20, 4);
    run(controller, 60, 12);
    run(controller, 20, 4);
    expect(run(controller, 60, 60)).toBe(DEFAULT_GRAPHICS_LEVEL + 1);
  });

  it('reaches full quality on a 50 Hz TV', () => {
    expect(run(createGraphicsQualityController(lowest), 50, 120)).toBe(0);
  });

  it('accepts a damaged saved level', () => {
    expect(createGraphicsQualityController(99).getLevel()).toBe(lowest);
    expect(createGraphicsQualityController(-3).getLevel()).toBe(0);
  });
});
