export type GraphicsQuality = 'low' | 'high';

export type GraphicsLevel = {
  quality: GraphicsQuality;
  /** Upper limit for the canvas pixel ratio. */
  maxPixelRatio: number;
  /** Draws this many frames a second. Without it, as many as the screen shows. */
  fps?: number;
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

/**
 * A TV has a large screen and a weak processor. Seen from a sofa, an even 30
 * frames a second looks better than an uneven 40, and a blurry picture shows at
 * once. So a TV gives up frames first, and never gets as blurry as a phone may.
 */
export const TV_GRAPHICS_LEVELS: readonly GraphicsLevel[] = [
  { quality: 'high', maxPixelRatio: 1.5 },
  { quality: 'high', maxPixelRatio: 1 },
  { quality: 'high', maxPixelRatio: 1, fps: 30 },
  { quality: 'high', maxPixelRatio: 0.85, fps: 30 },
  { quality: 'low', maxPixelRatio: 0.85, fps: 30 },
  { quality: 'low', maxPixelRatio: 0.7, fps: 30 },
];

export const DEFAULT_TV_GRAPHICS_LEVEL = 2;

// Remember what this screen can handle, so a slow TV starts at the right level.
// The first key also kept levels of fast screens that a power saver had slowed down.
const GRAPHICS_LEVEL_KEY = 'drawarium-graphics-level-2';
const TV_GRAPHICS_LEVEL_KEY = 'drawarium-tv-graphics-level';

export function readGraphicsLevel(tv = false): number {
  const usual = tv ? DEFAULT_TV_GRAPHICS_LEVEL : DEFAULT_GRAPHICS_LEVEL;
  try {
    const key = tv ? TV_GRAPHICS_LEVEL_KEY : GRAPHICS_LEVEL_KEY;
    const saved = Number(localStorage.getItem(key) ?? usual);
    return Number.isFinite(saved) ? saved : usual;
  } catch {
    return usual;
  }
}

export function writeGraphicsLevel(level: number, tv = false) {
  try {
    localStorage.setItem(tv ? TV_GRAPHICS_LEVEL_KEY : GRAPHICS_LEVEL_KEY, String(level));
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

/** A level with its own frame rate is too slow, or may be raised, below and above these shares. */
const SLOW_SHARE_OF_LIMIT = 0.75;
const FAST_SHARE_OF_LIMIT = 0.93;

const SLOW_SAMPLES_TO_DROP = 2;
const FAST_SAMPLES_TO_RAISE = 6;

// A power saver, a 30 Hz screen or a covered window can hold back a fast device.
// To tell, draw nothing for a few frames and see how often the browser asks.
const SCREEN_WARMUP_FRAMES = 3;
const SCREEN_FRAMES = 5;
/** Slower than this is a covered window or a busy page, not a screen. */
const MIN_SCREEN_FPS = 24;
/** Keeping up with a slow screen, with room for uneven frames. */
const SLOW_SCREEN_SHARE = 0.85;
const FAST_SCREEN_SHARE = 0.95;

export type GraphicsQualityController = {
  /** Returns the current level index after counting this frame. */
  update: (deltaTime: number) => number;
  getLevel: () => number;
  /** Forgets the frames counted so far, because other work slowed them down. */
  skip: () => void;
  /** While true, draw nothing: the speed of the screen itself is being measured. */
  isMeasuringScreen: () => boolean;
};

export function createGraphicsQualityController(
  initialLevel: number = DEFAULT_GRAPHICS_LEVEL,
  { slowFps, fastFps } = FULL_SPEED,
  levels: readonly GraphicsLevel[] = GRAPHICS_LEVELS,
): GraphicsQualityController {
  const lastLevel = levels.length - 1;
  let level = Math.min(lastLevel, Math.max(0, Math.round(initialLevel)));

  // One slow start is forgiven. A level that is too slow twice is not tried
  // again, so quality does not keep flickering between two levels.
  const failures = levels.map(() => 0);
  let elapsed = 0;
  let frames = 0;
  let slowSamples = 0;
  let fastSamples = 0;

  let screenFps = Infinity;
  let slowSampleFps = 0;
  let screenIntervals: number[] | null = null;
  let measuredAtLastLevel = false;

  const resetSample = () => {
    elapsed = 0;
    frames = 0;
  };

  /** Frames a second that this level can reach on this screen. */
  const goal = () => Math.min(screenFps, levels[level].fps ?? Infinity);

  const lower = () => {
    if (level === lastLevel) return;
    failures[level] += 1;
    level += 1;
  };

  const measureScreen = (intervals: number[], deltaTime: number) => {
    intervals.push(deltaTime);
    if (intervals.length < SCREEN_WARMUP_FRAMES + SCREEN_FRAMES) return;

    screenIntervals = null;
    const sorted = intervals.slice(SCREEN_WARMUP_FRAMES).sort((a, b) => a - b);
    const measuredFps = 1 / sorted[Math.floor(SCREEN_FRAMES / 2)];
    if (measuredFps < MIN_SCREEN_FPS) return;

    screenFps = measuredFps;
    // Less detail cannot help a device that already keeps up with its screen.
    if (slowSampleFps < goal() * SLOW_SCREEN_SHARE) lower();
  };

  const update = (deltaTime: number): number => {
    if (!Number.isFinite(deltaTime) || deltaTime <= 0) return level;

    // Ignore long pauses, such as background tabs.
    if (deltaTime > 2) {
      screenIntervals = null;
      resetSample();
      return level;
    }

    if (screenIntervals) {
      measureScreen(screenIntervals, deltaTime);
      return level;
    }

    elapsed += deltaTime;
    frames += 1;
    if (elapsed < SAMPLE_SECONDS) return level;

    const fps = frames / elapsed;
    resetSample();

    // The power saver is off again.
    if (fps > screenFps * 1.2) screenFps = Infinity;

    const limit = levels[level].fps ?? Infinity;
    const slow = Math.min(slowFps, screenFps * SLOW_SCREEN_SHARE, limit * SLOW_SHARE_OF_LIMIT);
    const fast = Math.min(fastFps, screenFps * FAST_SCREEN_SHARE, limit * FAST_SHARE_OF_LIMIT);
    slowSamples = fps < slow ? slowSamples + 1 : 0;
    fastSamples = fps > fast ? fastSamples + 1 : 0;

    if (slowSamples >= SLOW_SAMPLES_TO_DROP) {
      slowSamples = 0;
      // Nothing is left to lower there, so do not keep interrupting a slow device.
      if (level === lastLevel && measuredAtLastLevel) return level;
      measuredAtLastLevel = level === lastLevel;
      slowSampleFps = fps;
      screenIntervals = [];
    } else if (fastSamples >= FAST_SAMPLES_TO_RAISE && level > 0 && failures[level - 1] < 2) {
      level -= 1;
      fastSamples = 0;
    }

    return level;
  };

  const skip = () => {
    resetSample();
    slowSamples = 0;
    screenIntervals = null;
  };

  return { update, skip, getLevel: () => level, isMeasuringScreen: () => screenIntervals !== null };
}
