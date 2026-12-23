import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AQUARIUM_THEMES } from '../features/aquarium-customization/themeRegistry';
import { DEFAULT_AQUARIUM_CUSTOMIZATION } from '../features/aquarium-customization/types';
import { createWaterSound } from '../features/ambience/createWaterSound';
import { synthesizeEffect, synthesizeWater } from '../features/ambience/synthesizeWater';
import { getEveningLight, getWaterSound } from '../features/ambience/themeAmbience';

const peak = (channels: Float32Array[]) =>
  Math.max(
    ...channels.map((channel) => channel.reduce((most, x) => Math.max(most, Math.abs(x)), 0)),
  );

describe('the sound of a theme', () => {
  const withTheme = (id: string) => {
    const theme = AQUARIUM_THEMES.find((item) => item.id === id)!;
    return { ...DEFAULT_AQUARIUM_CUSTOMIZATION, ...theme.appearance, themeId: id };
  };

  it('comes from its water, and the theme can change any part of it', () => {
    const plain = getWaterSound({ ...withTheme('sunken-ship'), themeId: null });
    const ship = getWaterSound(withTheme('sunken-ship'));
    expect(ship.gurgles).toBeGreaterThan(plain.gurgles);
    expect(getEveningLight(withTheme('sunken-ship')).surface).toBe(
      getEveningLight({ ...withTheme('sunken-ship'), themeId: null }).surface,
    );
  });

  it.each(AQUARIUM_THEMES.map(({ id }) => id))('plays quietly and evenly in %s', (id) => {
    const steps = synthesizeWater(getWaterSound(withTheme(id)), undefined, 3);
    let step = steps.next();
    while (!step.done) step = steps.next();
    const [left, right] = step.value;
    expect(left).toHaveLength(right.length);
    const loudness = Math.sqrt(left.reduce((sum, x) => sum + x * x, 0) / left.length);
    expect(loudness).toBeGreaterThan(0.05);
    expect(loudness).toBeLessThan(0.2);
  });
});

it.each(['splash', 'plop', 'bubble', 'dive'] as const)('ends a %s without a click', (effect) => {
  const channels = synthesizeEffect(effect);
  expect(peak(channels)).toBeCloseTo(0.7);
  expect(Math.abs(channels[0].at(-1)!)).toBeLessThan(0.001);
});

describe('a browser that blocks sound', () => {
  let allowed = false;
  const started = vi.fn();
  const contexts: FakeContext[] = [];

  const param = () => ({
    value: 0,
    cancelScheduledValues() {},
    setValueAtTime() {},
    linearRampToValueAtTime() {},
  });
  const node = () => {
    const self = { gain: param(), frequency: param(), Q: param(), playbackRate: param() };
    return { ...self, connect: (next: unknown) => next, start: started, stop() {} };
  };
  class FakeContext extends EventTarget {
    state = 'suspended';
    currentTime = 0;
    destination = {};
    createGain = node;
    createBiquadFilter = node;
    createBufferSource = node;
    createBuffer = () => ({ copyToChannel() {} });
    constructor() {
      super();
      contexts.push(this);
    }
    async resume() {
      if (!allowed) return;
      this.state = 'running';
      this.dispatchEvent(new Event('statechange'));
    }
    async suspend() {
      this.state = 'suspended';
    }
    async close() {
      this.state = 'closed';
    }
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('AudioContext', FakeContext);
    allowed = false;
    contexts.length = 0;
    started.mockClear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('says so, saves no splashes for later, and starts at the first press', async () => {
    const onBlocked = vi.fn();
    const player = createWaterSound(onBlocked)!;
    player.setOn(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(onBlocked).toHaveBeenLastCalledWith(true);
    player.play('splash');
    expect(started).not.toHaveBeenCalled();

    allowed = true;
    document.dispatchEvent(new Event('keydown'));
    expect(onBlocked).toHaveBeenLastCalledWith(false);
    player.play('splash');
    expect(started).toHaveBeenCalledTimes(1);

    player.setOn(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(contexts[0].state).toBe('suspended');
    // Pressing a button must not bring back a sound that was turned off.
    document.dispatchEvent(new Event('keydown'));
    expect(contexts[0].state).toBe('suspended');
    player.destroy();
    expect(contexts[0].state).toBe('closed');
  });

  it('is not needed by a screen that stays silent', () => {
    createWaterSound(vi.fn())!.destroy();
    expect(contexts).toHaveLength(0);
  });
});
