import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Socket } from 'socket.io-client';
import { Aquarium, type AquariumMovement, type SwimArea } from '@aquarium/aquarium-engine';

import { createSchoolPath } from '../components/Aquarium3D/environment/schoolPath';
import { createMovementLink, type SharedMovement } from '../lib/shared-movement';

const STEP = 1 / 30;

const areaOf = (halfWidth: number): SwimArea => ({
  minX: -halfWidth,
  maxX: halfWidth,
  minY: -4,
  maxY: 4,
});
/** 16 by 9 on a TV, and a phone held upright. */
const TV = 8.8;
const PHONE = 2.3;
const createTank = (halfWidth: number, ids: string[]) => {
  const tank = new Aquarium({ width: 16, height: 10, depth: 10 });
  tank.setVisibleWater(areaOf(halfWidth), areaOf(halfWidth));
  ids.forEach((id) => tank.createFish(id));
  return tank;
};
const IDS = ['nemo', 'dory', 'gill', 'pearl', 'bubbles', 'coral'];

/** As over the network: only four messages a second, each a little late. */
function runTogether(
  leader: Aquarium,
  follower: Aquarium,
  seconds: number,
  each?: (time: number) => void,
) {
  const onTheWay: { at: number; movement: string }[] = [];
  for (let frame = 0; frame < seconds * 30; frame += 1) {
    const time = frame * STEP;
    leader.update(STEP);
    if (frame % 8 === 0) {
      const movement = JSON.stringify(leader.describeMovement());
      onTheWay.push({ at: time + 0.12, movement });
    }
    while (onTheWay[0]?.at <= time) {
      follower.followMovement(JSON.parse(onTheWay.shift()!.movement) as AquariumMovement);
    }
    follower.update(STEP);
    each?.(time);
  }
}
const farthestApart = (a: Aquarium, b: Aquarium) =>
  Math.max(
    ...a.getFish().map((fish) => {
      const other = b.getFish().find(({ id }) => id === fish.id)!;
      const { x, y, z } = fish.position;
      return Math.hypot(x - other.position.x, y - other.position.y, z - other.position.z);
    }),
  );

// Swimming is random. The same numbers every time keep chance out of these tests.
beforeEach(() => {
  let seed = 11;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('a screen that follows another one', () => {
  it('shows the fish in the same places', () => {
    const [tv, laptop] = [createTank(TV, IDS), createTank(TV, IDS)];
    runTogether(tv, laptop, 60, (time) => {
      if (time > 3) expect(farthestApart(tv, laptop)).toBeLessThan(0.8);
    });
    expect(farthestApart(tv, laptop)).toBeLessThan(0.4);
  });

  it('brings the fish together without a jump when it finds the others late', () => {
    const [tv, laptop] = [createTank(TV, IDS), createTank(TV, IDS)];
    for (let time = 0; time < 5; time += STEP) laptop.update(STEP);
    let last = laptop.getFish().map(({ position }) => ({ ...position }));
    runTogether(tv, laptop, 8, () => {
      const now = laptop.getFish().map(({ position }) => ({ ...position }));
      now.forEach(({ x, y, z }, index) => {
        const before = last[index];
        expect(Math.hypot(x - before.x, y - before.y, z - before.z)).toBeLessThan(0.3);
      });
      last = now;
    });
    expect(farthestApart(tv, laptop)).toBeLessThan(0.6);
  });

  it('puts the fish in their places at once when it opens', () => {
    const [tv, laptop] = [createTank(TV, IDS), createTank(TV, IDS)];
    laptop.followMovement(tv.describeMovement());
    expect(farthestApart(tv, laptop)).toBeLessThan(0.01);
  });

  it('keeps every fish on a narrow phone, at the same share of its width', () => {
    const [tv, phone] = [createTank(TV, IDS), createTank(PHONE, IDS)];
    runTogether(tv, phone, 40, (time) => {
      if (time < 4) return;
      for (const fish of phone.getFish()) {
        expect(Math.abs(fish.position.x)).toBeLessThan(PHONE - 0.7);
        const onTv = tv.getFish().find(({ id }) => id === fish.id)!;
        expect(Math.abs(fish.position.x / 1.3 - onTv.position.x / 7.8)).toBeLessThan(0.45);
        // It looks the same way.
        if (Math.abs(onTv.velocity.x) > 0.5 && Math.abs(fish.velocity.x) > 0.5) {
          expect(fish.direction).toBe(fish.velocity.x > 0 ? 'right' : 'left');
        }
      }
    });
  });

  it('shows the same food, until it is eaten', () => {
    const [tv, laptop] = [createTank(TV, IDS), createTank(TV, IDS)];
    runTogether(tv, laptop, 1);
    tv.addFood({ id: 'pellet', position: { x: 2, y: 2, z: 0 } });
    runTogether(tv, laptop, 0.6);
    expect(laptop.getFood().map(({ id }) => id)).toEqual(['pellet']);
    expect(laptop.getFood()[0].position.x).toBeCloseTo(2, 2);
    runTogether(tv, laptop, 25);
    expect(tv.getFood()).toEqual([]);
    expect(laptop.getFood()).toEqual([]);
  });

  it('does not run ahead of a slow screen', () => {
    const [tv, laptop] = [createTank(TV, IDS), createTank(TV, IDS)];
    for (let frame = 0; frame < 900; frame += 1) {
      // Twelve frames a second: its water runs at 60 percent of the real pace.
      if (frame % 5 === 0) for (let part = 0; part < 2; part += 1) tv.update(0.05);
      if (frame % 8 === 0) laptop.followMovement(tv.describeMovement(0.6));
      laptop.update(STEP);
    }
    expect(farthestApart(tv, laptop)).toBeLessThan(0.3);
  });

  it('leaves the answer to a touch to the screen that leads', () => {
    const [tv, phone] = [createTank(TV, IDS), createTank(PHONE, IDS)];
    runTogether(tv, phone, 1);
    phone.touchFish('nemo');
    expect(phone.getFish()[0].behavior).toBe('wandering');
    tv.touchFish('nemo');
    expect(tv.getFish()[0].behavior).not.toBe('wandering');
  });

  it('lets the fish swim by themselves when the other screen is gone', () => {
    const [tv, laptop] = [createTank(TV, IDS), createTank(TV, IDS)];
    runTogether(tv, laptop, 5);
    expect(laptop.isFollowing()).toBe(true);
    const last = laptop.getFish().map(({ position }) => ({ ...position }));
    for (let time = 0; time < 6; time += STEP) laptop.update(STEP);
    expect(laptop.isFollowing()).toBe(false);
    laptop.getFish().forEach(({ position }, index) => {
      const { x, y, z } = last[index];
      const way = Math.hypot(position.x - x, position.y - y, position.z - z);
      expect(way).toBeGreaterThan(0.2);
    });
  });
});

it('sends the schools far behind the same way', () => {
  const water = { halfWidth: 14, minY: -2, maxY: 4, minZ: -11.5, maxZ: -8 };
  const tv = createSchoolPath(water);
  const laptop = createSchoolPath(water);
  for (let time = 0; time < 30; time += STEP) tv.update(STEP);
  for (let frame = 0; frame < 60 * 30; frame += 1) {
    tv.update(STEP);
    laptop.update(STEP);
    if (frame % 8 === 0) laptop.follow(tv.describe());
  }
  for (const lag of [0, 3, 8]) {
    const a = tv.at(lag, { x: 0, y: 0, z: 0 });
    const b = laptop.at(lag, { x: 0, y: 0, z: 0 });
    expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(0.2);
  }
});

describe('the link between the screens', () => {
  const NEWS = { time: 5 } as SharedMovement;

  function createSocket() {
    const listeners = new Map<string, Set<(event?: unknown) => void>>();
    const sent: unknown[][] = [];
    let answer = true;
    const emit = (...message: unknown[]) => {
      sent.push(message.filter((part) => typeof part !== 'function'));
      const acknowledge = message.at(-1);
      if (typeof acknowledge === 'function') acknowledge({ ok: answer });
    };
    const socket = {
      connected: true,
      emit,
      volatile: { emit },
      on: (event: string, listener: () => void) =>
        listeners.set(event, (listeners.get(event) ?? new Set()).add(listener)),
      off: (event: string, listener: () => void) => listeners.get(event)?.delete(listener),
    };
    return {
      socket: socket as unknown as Socket,
      sent,
      refuse: (refuses: boolean) => (answer = !refuses),
      say: (event: string, payload?: object) =>
        listeners.get(event)?.forEach((listener) => listener(payload)),
      listening: () => [...listeners.values()].some(({ size }) => size > 0),
    };
  }

  it('says nothing while this screen is alone', () => {
    const { socket, sent } = createSocket();
    const link = createMovementLink(socket, 'reef');
    link.watch(1.78);
    link.watch(1.78);
    link.tell(() => NEWS);
    expect(sent).toEqual([['aquarium:watch', { aquariumId: 'reef', aspect: 1.78 }]]);
  });

  it('tells the others four times a second, and only while it leads', () => {
    const { socket, sent, say } = createSocket();
    const link = createMovementLink(socket, 'reef');
    link.watch(1.78);
    say('aquarium:movement-role', { aquariumId: 'another', role: 'lead' });
    link.tell(() => NEWS, 0);
    say('aquarium:movement-role', { aquariumId: 'reef', role: 'lead' });
    for (let now = 0; now < 1000; now += 50) link.tell(() => NEWS, now);
    expect(sent.filter(([event]) => event === 'aquarium:movement')).toHaveLength(4);
  });

  it('gives each message once, and none after the connection is lost', () => {
    const { socket, say } = createSocket();
    const link = createMovementLink(socket, 'reef');
    link.watch(1.78);
    say('aquarium:movement-role', { aquariumId: 'reef', role: 'follow' });
    say('aquarium:movement', { aquariumId: 'reef', movement: NEWS });
    expect(link.follows()).toBe(true);
    expect(link.takeNews()).toBe(NEWS);
    expect(link.takeNews()).toBeNull();
    say('disconnect');
    expect(link.follows()).toBe(false);
  });

  it('asks again while the page is still joining, and after a new connection', () => {
    vi.useFakeTimers();
    const { socket, sent, refuse, say } = createSocket();
    const link = createMovementLink(socket, 'reef');
    refuse(true);
    link.watch(1.78);
    vi.advanceTimersByTime(2_100);
    expect(sent).toHaveLength(2);
    refuse(false);
    vi.advanceTimersByTime(2_100);
    expect(sent).toHaveLength(3);
    vi.advanceTimersByTime(10_000);
    expect(sent).toHaveLength(3);
    say('connect');
    expect(sent).toHaveLength(4);
  });

  it('steps back while the page is hidden, and stops with the view', () => {
    const { socket, sent, say, listening } = createSocket();
    const link = createMovementLink(socket, 'reef');
    link.watch(1.78);
    say('aquarium:movement-role', { aquariumId: 'reef', role: 'lead' });
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(sent.at(-1)).toEqual(['aquarium:unwatch', 'reef']);
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(sent.at(-1)?.[0]).toBe('aquarium:watch');
    link.stop();
    expect(sent.at(-1)).toEqual(['aquarium:unwatch', 'reef']);
    expect(listening()).toBe(false);
  });
});
