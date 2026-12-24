import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createMover, lidOpenness, type MoverContext } from '../components/Aquarium3D/reef/movers';
import { createReefObject } from '../components/Aquarium3D/reef/reefObjects';

const context = (releaseBubble = vi.fn()): MoverContext => ({
  deltaTime: 1 / 60,
  calm: 0,
  releaseBubble,
});

describe('the lid of a chest', () => {
  it('is open at first, closes, and opens again without a jump', () => {
    expect(lidOpenness(0)).toBe(1);
    expect(lidOpenness(16)).toBe(0);
    let before = lidOpenness(0);
    for (let time = 0; time < 60; time += 1 / 60) {
      const now = lidOpenness(time);
      expect(Math.abs(now - before)).toBeLessThan(0.06);
      expect(now).toBeGreaterThanOrEqual(0);
      expect(now).toBeLessThan(1.1);
      before = now;
    }
  });

  it('lets out some air each round', () => {
    const { material } = createReefObject('treasure-chest', '#7d5230', 'chest');
    const mover = createMover(material.userData.motion, new THREE.Group(), 1)!;
    mover.place({ x: 2, y: -3, z: 0, scale: 1, rotation: 0 });
    const releaseBubble = vi.fn();
    for (let frame = 0; frame < 27 * 60; frame++) mover.update(context(releaseBubble));
    expect(releaseBubble.mock.calls.length).toBeGreaterThan(15);
    expect(releaseBubble.mock.calls.length).toBeLessThan(48);
    for (const [x] of releaseBubble.mock.calls) expect(Math.abs(x - 2)).toBeLessThan(0.6);
  });
});

describe('a crab', () => {
  const walkingCrab = () => {
    const { material } = createReefObject('crab', '#a24a2c', 'crab');
    const group = new THREE.Group();
    const mover = createMover(material.userData.motion, group, 7)!;
    const placeAt = (x: number) =>
      mover.place({
        x,
        y: -3,
        z: 1,
        scale: 1,
        rotation: 0,
        groundAt: (shift) => ({ x: x + shift * 18, y: -3 + shift }),
      });
    return { group, mover, placeAt };
  };

  it('walks and rests near its place, and stays on the sand', () => {
    const { group, mover, placeAt } = walkingCrab();
    placeAt(0);
    group.position.set(0, -3, 1);
    let still = 0;
    let furthest = 0;
    const frames = 120 * 60;
    for (let frame = 0; frame < frames; frame++) {
      const { x } = group.position;
      mover.update(context());
      const step = Math.abs(group.position.x - x);
      if (step < 0.0002) still++;
      expect(step).toBeLessThan(0.02);
      expect(group.position.y).toBeCloseTo(-3 + group.position.x / 18);
      furthest = Math.max(furthest, Math.abs(group.position.x));
    }
    expect(furthest).toBeGreaterThan(0.3);
    expect(furthest).toBeLessThan(1.5);
    expect(still / frames).toBeGreaterThan(0.2);
    expect(still / frames).toBeLessThan(0.95);
  });

  it('starts from the new place after somebody moves it', () => {
    const { group, mover, placeAt } = walkingCrab();
    placeAt(0);
    for (let frame = 0; frame < 20 * 60; frame++) mover.update(context());
    placeAt(4);
    group.position.x = 4;
    mover.update(context());
    expect(group.position.x).toBeCloseTo(4, 2);
  });
});
