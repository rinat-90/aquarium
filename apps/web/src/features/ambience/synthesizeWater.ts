import type { WaterSound } from './themeAmbience';

/**
 * All sounds are calculated here, so there is nothing to download or license.
 * Water is heard mostly through its bubbles: each one rings for a few
 * hundredths of a second, small ones higher than large ones.
 */

/** Enough for water, and half the work of the usual 48000. */
export const SAMPLE_RATE = 24_000;
export const LOOP_SECONDS = 20;
const SEAM_SECONDS = 1;
/** Samples to calculate before the page may draw again. */
const PAUSE_AFTER = 60_000;

/** Average loudness of the finished loop. The player turns it down from there. */
const LOOP_LEVEL = 0.1;
const EFFECT_PEAK = 0.7;

type Random = () => number;
export type Stereo = [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];

export type WaterEffect =
  /** A handful of food lands on the surface. */
  | 'splash'
  /** A few pellets, under a finger. */
  | 'plop'
  /** A fish notices a touch. */
  | 'bubble'
  /** A new fish drops in. */
  | 'dive';

const between = (random: Random, low: number, high: number) => low + (high - low) * random();
/** Even steps in pitch rather than in frequency. */
const pitchAround = (random: Random, hz: number, octaves: number) =>
  hz * 2 ** between(random, -octaves, octaves);

/** Adds one ringing bubble. In a loop, its end wraps around to the start. */
function addBubble(
  [left, right]: Stereo,
  bubble: { at: number; hz: number; level: number; pan: number; rise: number },
) {
  const length = left.length;
  // The radius sets the pitch, and with it how fast the sound dies away.
  const radius = 3 / bubble.hz;
  const damping = 0.13 / radius + 0.0072 * radius ** -1.5;
  const samples = Math.min(length, Math.ceil((6 / damping) * SAMPLE_RATE));
  const start = Math.floor(bubble.at * SAMPLE_RATE);
  const leftLevel = bubble.level * Math.cos((bubble.pan * Math.PI) / 2);
  const rightLevel = bubble.level * Math.sin((bubble.pan * Math.PI) / 2);
  let phase = 0;
  for (let i = 0; i < samples; i++) {
    const time = i / SAMPLE_RATE;
    // Rising towards the surface, a bubble gets a little higher.
    phase += (2 * Math.PI * bubble.hz * (1 + bubble.rise * damping * time)) / SAMPLE_RATE;
    const attack = Math.min(1, time / 0.0015);
    const value = Math.sin(phase) * Math.exp(-damping * time) * attack;
    const index = (start + i) % length;
    left[index] += value * leftLevel;
    right[index] += value * rightLevel;
  }
}

function scale(channels: Stereo, factor: number) {
  for (const channel of channels) {
    for (let i = 0; i < channel.length; i++) channel[i] *= factor;
  }
}

function level(channels: Stereo) {
  let sum = 0;
  for (const channel of channels) {
    for (let i = 0; i < channel.length; i++) sum += channel[i] * channel[i];
  }
  return Math.sqrt(sum / (channels[0].length * channels.length));
}

/** Noise without its high end, which is what moving water sounds like from inside. */
function* hum(random: Random, humHz: number, seconds: number) {
  const loop = Math.floor(seconds * SAMPLE_RATE);
  const seam = Math.floor(SEAM_SECONDS * SAMPLE_RATE);
  const raw = new Float32Array(loop + seam);
  const keep = Math.exp((-2 * Math.PI * humHz) / SAMPLE_RATE);
  const cutLow = Math.exp((-2 * Math.PI * 110) / SAMPLE_RATE);
  let first = 0;
  let second = 0;
  let rumble = 0;
  for (let i = 0; i < raw.length; i++) {
    first = first * keep + (random() * 2 - 1) * (1 - keep);
    second = second * keep + first * (1 - keep);
    if (i % PAUSE_AFTER === 0) yield;
    // Small speakers only rattle below this.
    rumble = rumble * cutLow + second * (1 - cutLow);
    raw[i] = second - rumble;
  }

  const result = new Float32Array(loop);
  for (let i = 0; i < loop; i++) {
    if (i % PAUSE_AFTER === 0) yield;
    // The end fades into the start, so nobody hears where the loop begins.
    const mix = Math.min(1, i / seam);
    const value = mix === 1 ? raw[i] : raw[i] * Math.sqrt(mix) + raw[loop + i] * Math.sqrt(1 - mix);
    const turn = (2 * Math.PI * i) / loop;
    result[i] = value * (1 + 0.22 * Math.sin(turn * 2) + 0.16 * Math.sin(turn * 5 + 1));
  }
  return result;
}

/** An endless loop of quiet water. Pauses between steps, so that a slow TV keeps drawing. */
export function* synthesizeWater(
  sound: WaterSound,
  random: Random = Math.random,
  seconds = LOOP_SECONDS,
): Generator<void, Stereo> {
  const channels: Stereo = [
    yield* hum(random, sound.humHz, seconds),
    yield* hum(random, sound.humHz, seconds),
  ];
  scale(channels, (LOOP_LEVEL * sound.hum) / level(channels));
  yield;

  const count = Math.round(sound.bubbles * seconds);
  for (let i = 0; i < count; i++) {
    addBubble(channels, {
      at: random() * seconds,
      hz: pitchAround(random, sound.bubbleHz, 1.1),
      // Most are far away and hardly heard.
      level: 0.03 + 0.6 * random() ** 3,
      pan: between(random, 0.15, 0.85),
      rise: random() < 0.4 ? between(random, 0.02, 0.1) : 0,
    });
    if (i % 25 === 24) yield;
  }

  const gurgles = Math.round((sound.gurgles * seconds) / 60);
  for (let i = 0; i < gurgles; i++) {
    let at = ((i + random()) * seconds) / gurgles;
    let hz = sound.bubbleHz * between(random, 0.28, 0.42);
    const pan = between(random, 0.25, 0.75);
    const size = 3 + Math.floor(random() * 4);
    for (let k = 0; k < size; k++) {
      addBubble(channels, { at: at % seconds, hz, level: 0.42 * (1 - k / size), pan, rise: 0.08 });
      at += between(random, 0.07, 0.17);
      hz *= between(random, 1.02, 1.16);
    }
    yield;
  }

  scale(channels, LOOP_LEVEL / level(channels));
  return channels;
}

const EFFECTS: Record<
  WaterEffect,
  { seconds: number; spray: number; bubbles: number; hz: number; spread: number; thump: number }
> = {
  splash: { seconds: 1.1, spray: 0.5, bubbles: 20, hz: 850, spread: 0.55, thump: 0 },
  plop: { seconds: 0.5, spray: 0.06, bubbles: 4, hz: 620, spread: 0.2, thump: 0 },
  bubble: { seconds: 0.45, spray: 0, bubbles: 2, hz: 380, spread: 0.12, thump: 0 },
  dive: { seconds: 2, spray: 0.8, bubbles: 46, hz: 560, spread: 1.2, thump: 0.45 },
};

/** One short sound that answers something in the aquarium. */
export function synthesizeEffect(effect: WaterEffect, random: Random = Math.random): Stereo {
  const { seconds, spray, bubbles, hz, spread, thump } = EFFECTS[effect];
  const length = Math.floor(seconds * SAMPLE_RATE);
  const channels: Stereo = [new Float32Array(length), new Float32Array(length)];

  if (spray > 0) {
    for (const channel of channels) {
      let low = 0;
      let lower = 0;
      for (let i = 0; i < length; i++) {
        const time = i / SAMPLE_RATE;
        // Bright as it breaks the surface, then dull under water.
        const cutoff = 500 + 4200 * Math.exp(-time * 11);
        const keep = Math.exp((-2 * Math.PI * cutoff) / SAMPLE_RATE);
        low = low * keep + (random() * 2 - 1) * (1 - keep);
        lower = lower * 0.93 + low * 0.07;
        const fade = Math.min(1, time / 0.012) * Math.exp((-time * 6) / seconds);
        channel[i] = (low - lower) * fade * spray;
      }
    }
  }

  if (thump > 0) {
    addBubble(channels, { at: 0.02, hz: 130, level: thump, pan: 0.5, rise: 0.02 });
  }

  for (let i = 0; i < bubbles; i++) {
    // The first ones come at once and the last ones trail behind.
    const progress = bubbles === 1 ? 0 : i / (bubbles - 1);
    addBubble(channels, {
      at: progress ** 1.7 * spread * between(random, 0.75, 1),
      hz: pitchAround(random, hz, effect === 'bubble' ? 0.15 : 0.9) * (1 + progress * 0.3),
      level: between(random, 0.25, 0.6) * (1 - progress * 0.65),
      pan: between(random, 0.3, 0.7),
      rise: 0.1,
    });
  }

  // A bubble that is still ringing must not wrap around, or end with a click.
  const tail = Math.floor(0.06 * SAMPLE_RATE);
  let peak = 0;
  for (const channel of channels) {
    for (let i = 0; i < tail; i++) channel[length - 1 - i] *= i / tail;
    for (const value of channel) peak = Math.max(peak, Math.abs(value));
  }
  scale(channels, EFFECT_PEAK / peak);
  return channels;
}
