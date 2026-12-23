export type GraphicsQuality = 'low' | 'high';

export type GraphicsLevel = {
  quality: GraphicsQuality;
  /** Upper limit for the canvas pixel ratio. */
  maxPixelRatio: number;
};

/** From sharpest to cheapest. Start sharp and step down only when needed. */
export const GRAPHICS_LEVELS: readonly GraphicsLevel[] = [
  { quality: 'high', maxPixelRatio: 2 },
  { quality: 'high', maxPixelRatio: 1.25 },
  { quality: 'high', maxPixelRatio: 0.85 },
  { quality: 'low', maxPixelRatio: 0.65 },
  { quality: 'low', maxPixelRatio: 0.45 },
];

export const DEFAULT_GRAPHICS_LEVEL = 1;

// Remember what this screen can handle, so a slow TV starts at the right level.
const GRAPHICS_LEVEL_KEY = 'drawarium-graphics-level';

export function readGraphicsLevel(): number {
  try {
    const saved = Number(localStorage.getItem(GRAPHICS_LEVEL_KEY) ?? DEFAULT_GRAPHICS_LEVEL);
    return Number.isFinite(saved) ? saved : DEFAULT_GRAPHICS_LEVEL;
  } catch {
    return DEFAULT_GRAPHICS_LEVEL;
  }
}

export function writeGraphicsLevel(level: number) {
  try {
    localStorage.setItem(GRAPHICS_LEVEL_KEY, String(level));
  } catch {
    // Private browsing can block storage. The level is only a hint.
  }
}

const SAMPLE_SECONDS = 1.5;
const SLOW_FPS = 40;
// Some TVs refresh at 50 Hz, so 48 already means "never misses a frame".
const FAST_FPS = 48;
const FULL_SPEED = { slowFps: SLOW_FPS, fastFps: FAST_FPS };

/** A preview draws 30 frames a second, and never gets sharper than it started. */
export const PREVIEW_FPS = 30;
export const PREVIEW_SPEED = { slowFps: 22, fastFps: Infinity };

const SLOW_SAMPLES_TO_DROP = 2;
const FAST_SAMPLES_TO_RAISE = 6;

export type GraphicsQualityController = {
  /** Returns the current level index after counting this frame. */
  update: (deltaTime: number) => number;
  getLevel: () => number;
};

export function createGraphicsQualityController(
  initialLevel: number = DEFAULT_GRAPHICS_LEVEL,
  { slowFps, fastFps } = FULL_SPEED,
): GraphicsQualityController {
  const lastLevel = GRAPHICS_LEVELS.length - 1;
  let level = Math.min(lastLevel, Math.max(0, Math.round(initialLevel)));

  // One slow start is forgiven. A level that is too slow twice is not tried
  // again, so quality does not keep flickering between two levels.
  const failures = GRAPHICS_LEVELS.map(() => 0);
  let elapsed = 0;
  let frames = 0;
  let slowSamples = 0;
  let fastSamples = 0;

  const resetSample = () => {
    elapsed = 0;
    frames = 0;
  };

  const update = (deltaTime: number): number => {
    if (!Number.isFinite(deltaTime) || deltaTime <= 0) return level;

    // Ignore long pauses, such as background tabs.
    if (deltaTime > 2) {
      resetSample();
      return level;
    }

    elapsed += deltaTime;
    frames += 1;
    if (elapsed < SAMPLE_SECONDS) return level;

    const fps = frames / elapsed;
    resetSample();

    slowSamples = fps < slowFps ? slowSamples + 1 : 0;
    fastSamples = fps > fastFps ? fastSamples + 1 : 0;

    if (slowSamples >= SLOW_SAMPLES_TO_DROP && level < lastLevel) {
      failures[level] += 1;
      level += 1;
      slowSamples = 0;
    } else if (fastSamples >= FAST_SAMPLES_TO_RAISE && level > 0 && failures[level - 1] < 2) {
      level -= 1;
      fastSamples = 0;
    }

    return level;
  };

  return { update, getLevel: () => level };
}
