import {
  SAMPLE_RATE,
  synthesizeEffect,
  synthesizeWater,
  type Stereo,
  type WaterEffect,
} from './synthesizeWater';
import type { WaterSound } from './themeAmbience';

/** Quiet enough to talk over. The TV's own volume does the rest. */
const WATER_VOLUME = 0.4;
const EFFECT_VOLUME: Record<WaterEffect, number> = {
  splash: 0.3,
  plop: 0.2,
  bubble: 0.16,
  dive: 0.42,
};
/** In the evening everything is softer, and the high sounds go first. */
const EVENING = { volume: 0.7, highestHz: 1100 };
const DAY = { volume: 1, highestHz: 11_000 };

const FADE_SECONDS = 0.4;
const THEME_FADE_SECONDS = 2.5;
const EVENING_FADE_SECONDS = 4;
/** A child who taps fast should hear drops, not a rattle. */
const EFFECT_GAP_SECONDS = 0.07;
/** Browsers do not say that sound is blocked. It just does not start by then. */
const START_TIMEOUT_MS = 700;

/** What counts as "somebody is here" for browsers. */
const GESTURES = ['pointerup', 'touchend', 'click', 'keydown'] as const;

type OldWindow = { webkitAudioContext?: typeof AudioContext };

export type WaterSoundPlayer = {
  setOn(on: boolean): void;
  setSound(sound: WaterSound): void;
  setEvening(evening: boolean): void;
  play(effect: WaterEffect): void;
  destroy(): void;
};

/**
 * Plays the water of one screen. Browsers stay silent until somebody touches
 * the page or presses a key: `onBlocked` says so, and the first touch starts it.
 */
export function createWaterSound(onBlocked: (blocked: boolean) => void): WaterSoundPlayer | null {
  const Context = window.AudioContext ?? (window as OldWindow).webkitAudioContext;
  if (!Context) return null;

  let context: AudioContext | null = null;
  let master: GainNode;
  let tone: BiquadFilterNode;
  let mood: GainNode;
  let water: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  const effects = new Map<WaterEffect, AudioBuffer>();
  const lastPlayed = new Map<WaterEffect, number>();

  let on = false;
  let evening = false;
  let sound: WaterSound | null = null;
  let playing = '';
  /** Changes when a loop that is still being calculated is no longer wanted. */
  let version = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const fade = (parameter: AudioParam, value: number, seconds: number) => {
    const now = context!.currentTime;
    parameter.cancelScheduledValues(now);
    parameter.setValueAtTime(parameter.value, now);
    parameter.linearRampToValueAtTime(value, now + seconds);
  };

  const toBuffer = (channels: Stereo) => {
    const buffer = context!.createBuffer(2, channels[0].length, SAMPLE_RATE);
    channels.forEach((channel, index) => buffer.copyToChannel(channel, index));
    return buffer;
  };

  const applyEvening = (seconds: number) => {
    const { volume, highestHz } = evening ? EVENING : DAY;
    fade(mood.gain, volume, seconds);
    fade(tone.frequency, highestHz, seconds);
  };

  async function updateWater() {
    if (!context || !sound) return;
    const key = JSON.stringify(sound);
    if (key === playing) return;
    playing = key;
    const mine = ++version;

    const steps = synthesizeWater(sound);
    let step = steps.next();
    while (!step.done) {
      await new Promise((resolve) => setTimeout(resolve));
      if (mine !== version) return;
      step = steps.next();
    }

    const source = context.createBufferSource();
    source.buffer = toBuffer(step.value);
    source.loop = true;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(mood);
    source.start();
    fade(gain.gain, WATER_VOLUME, THEME_FADE_SECONDS);

    if (water) {
      fade(water.gain.gain, 0, THEME_FADE_SECONDS);
      water.source.stop(context.currentTime + THEME_FADE_SECONDS);
    }
    water = { source, gain };
  }

  const start = () => {
    if (!context) {
      context = new Context();
      context.addEventListener('statechange', () => {
        if (context?.state === 'running') onBlocked(false);
      });
      master = context.createGain();
      master.gain.value = 0;
      tone = context.createBiquadFilter();
      tone.type = 'lowpass';
      tone.Q.value = 0.5;
      mood = context.createGain();
      mood.connect(tone).connect(master).connect(context.destination);
      applyEvening(0);
    }
    void updateWater();
    fade(master.gain, 1, FADE_SECONDS);
    // While sound is blocked, this can stay unanswered until the first touch.
    void context.resume().catch(() => {});
  };

  /** On, and somebody can see the page. */
  const update = () => {
    clearTimeout(timer);
    if (on && document.visibilityState === 'visible') {
      start();
      timer = setTimeout(() => {
        if (context && context.state !== 'running') onBlocked(true);
      }, START_TIMEOUT_MS);
      return;
    }
    onBlocked(false);
    if (!context) return;
    fade(master.gain, 0, FADE_SECONDS);
    timer = setTimeout(() => void context?.suspend().catch(() => {}), FADE_SECONDS * 1000 + 50);
  };

  const handleGesture = () => {
    if (on && context && context.state !== 'running') void context.resume().catch(() => {});
  };

  document.addEventListener('visibilitychange', update);
  for (const gesture of GESTURES) document.addEventListener(gesture, handleGesture, true);

  return {
    setOn(next) {
      if (on === next) return;
      on = next;
      update();
    },

    setSound(next) {
      sound = next;
      if (on) void updateWater();
    },

    setEvening(next) {
      if (evening === next) return;
      evening = next;
      if (context) applyEvening(EVENING_FADE_SECONDS);
    },

    play(effect) {
      // Sounds started while blocked would all come out at the first touch.
      if (!on || context?.state !== 'running') return;
      const now = context.currentTime;
      if (now - (lastPlayed.get(effect) ?? -1) < EFFECT_GAP_SECONDS) return;
      lastPlayed.set(effect, now);

      let buffer = effects.get(effect);
      if (!buffer) {
        buffer = toBuffer(synthesizeEffect(effect));
        effects.set(effect, buffer);
      }
      const source = context.createBufferSource();
      source.buffer = buffer;
      // No two drops sound the same.
      source.playbackRate.value = 0.85 + Math.random() * 0.35;
      const gain = context.createGain();
      gain.gain.value = EFFECT_VOLUME[effect];
      source.connect(gain).connect(mood);
      source.start();
    },

    destroy() {
      version++;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
      for (const gesture of GESTURES) document.removeEventListener(gesture, handleGesture, true);
      void context?.close().catch(() => {});
      context = null;
    },
  };
}
