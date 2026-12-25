import { describe, expect, it } from 'vitest';
import {
  createGraphicsQualityController,
  DEFAULT_GRAPHICS_LEVEL,
  DEFAULT_TV_GRAPHICS_LEVEL,
  GRAPHICS_LEVELS,
  TV_GRAPHICS_LEVELS,
} from '../components/Aquarium3D/createGraphicsQualityController';

const lowest = GRAPHICS_LEVELS.length - 1;

function run(
  controller: ReturnType<typeof createGraphicsQualityController>,
  fps: number,
  seconds: number,
  screenFps = Math.max(60, fps),
) {
  let elapsed = 0;
  while (elapsed < seconds) {
    // Without drawing, frames come as fast as the screen allows.
    const interval = 1 / (controller.isMeasuringScreen() ? screenFps : fps);
    controller.update(interval);
    elapsed += interval;
  }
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

  it('stays sharp when a power saver holds the browser at 30 frames', () => {
    expect(run(createGraphicsQualityController(0), 30, 120, 30)).toBe(0);
  });

  it('returns to full quality at 30 frames, even from the lowest level', () => {
    expect(run(createGraphicsQualityController(lowest), 30, 120, 30)).toBe(0);
  });

  it('still steps down when it is too slow for a 30 Hz screen', () => {
    expect(run(createGraphicsQualityController(), 18, 60, 30)).toBe(lowest);
  });

  it('steps down on a slow device that also runs at 30 frames', () => {
    expect(run(createGraphicsQualityController(), 30, 60, 60)).toBe(lowest);
  });

  it('notices that the power saver is off', () => {
    const controller = createGraphicsQualityController();
    run(controller, 30, 30, 30);
    run(controller, 60, 10);
    expect(run(controller, 30, 60, 60)).toBe(lowest);
  });

  it('does not blame the graphics when the window is covered', () => {
    expect(run(createGraphicsQualityController(), 2, 60, 2)).toBe(DEFAULT_GRAPHICS_LEVEL);
  });

  it('measures the screen only once when nothing is left to lower', () => {
    const controller = createGraphicsQualityController(lowest);
    run(controller, 15, 10);
    let skipped = 0;
    for (let frame = 0; frame < 15 * 60; frame += 1) {
      controller.update(1 / 15);
      if (controller.isMeasuringScreen()) skipped += 1;
    }
    expect(skipped).toBe(0);
  });

  it('accepts a damaged saved level', () => {
    expect(createGraphicsQualityController(99).getLevel()).toBe(lowest);
    expect(createGraphicsQualityController(-3).getLevel()).toBe(0);
  });
});

describe('graphics quality on a TV', () => {
  const lowestOnTv = TV_GRAPHICS_LEVELS.length - 1;
  const createForTv = (level = DEFAULT_TV_GRAPHICS_LEVEL) =>
    createGraphicsQualityController(level, undefined, TV_GRAPHICS_LEVELS);

  /** The view holds a level with its own frame rate back to that rate. */
  function runTv(
    controller: ReturnType<typeof createGraphicsQualityController>,
    canDraw: (level: number) => number,
    seconds: number,
    screenFps = 60,
  ) {
    let elapsed = 0;
    while (elapsed < seconds) {
      const level = controller.getLevel();
      const limit = TV_GRAPHICS_LEVELS[level].fps ?? screenFps;
      const drawn = Math.min(canDraw(level), limit, screenFps);
      const interval = 1 / (controller.isMeasuringScreen() ? screenFps : drawn);
      controller.update(interval);
      elapsed += interval;
    }
    return controller.getLevel();
  }

  it('starts with every pixel of a Full HD screen', () => {
    expect(TV_GRAPHICS_LEVELS[createForTv().getLevel()].maxPixelRatio).toBe(1);
  });

  it('never gets as blurry as a small screen may', () => {
    expect(runTv(createForTv(), () => 8, 120)).toBe(lowestOnTv);
    expect(TV_GRAPHICS_LEVELS[lowestOnTv].maxPixelRatio).toBeGreaterThanOrEqual(0.7);
  });

  it('stays sharp at an even 30 frames when it cannot draw 60', () => {
    expect(runTv(createForTv(), () => 34, 300)).toBe(DEFAULT_TV_GRAPHICS_LEVEL);
  });

  it('draws every frame on a fast TV', () => {
    expect(TV_GRAPHICS_LEVELS[runTv(createForTv(), () => 200, 120)].fps).toBeUndefined();
  });

  it('is not misled by a 50 Hz screen, where 30 frames become 25', () => {
    expect(runTv(createForTv(), (level) => (level >= 2 ? 25 : 50), 120, 50)).toBeLessThan(
      DEFAULT_TV_GRAPHICS_LEVEL + 1,
    );
  });

  it('does not count frames that loading slowed down', () => {
    const controller = createForTv();
    for (let frame = 0; frame < 100; frame += 1) {
      controller.skip();
      controller.update(0.5);
    }
    expect(controller.getLevel()).toBe(DEFAULT_TV_GRAPHICS_LEVEL);
  });
});
