import { beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import {
  createFishIntroductions,
  MAX_WAITING,
  planShot,
} from '../components/Aquarium3D/fishIntroduction';
import { fishCredit } from '../lib/fish-credit';
import { recentArtists, rememberArtist } from '../lib/recent-artists';
import type { CreatedFish } from '../types/fish';

const HOME = { x: -4, y: -1, z: -3 };

const createCamera = (aspect: number) => {
  const camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 100);
  camera.position.set(0, 2, 12);
  camera.lookAt(0, 0, 0);
  return camera;
};

const introduceAll = (ids: string[]) => {
  const captions: (string | null)[] = [];
  const introductions = createFishIntroductions((id) => captions.push(id));
  ids.forEach((id) => introductions.add(id));
  return { introductions, captions };
};

describe('introducing new fish', () => {
  it('shows one fish at a time, each with its own caption', () => {
    const { introductions, captions } = introduceAll(['a', 'b']);
    introductions.update(0.1);
    expect(introductions.isIntroducing('a')).toBe(true);
    expect(introductions.isWaiting('b')).toBe(true);
    for (let time = 0; time < 30; time += 0.1) introductions.update(0.1);
    expect(captions).toEqual(['a', null, 'b', null]);
    expect(introductions.isWaiting('b') || introductions.isIntroducing('b')).toBe(false);
  });

  it('waits for a drawing that is still loading, so a 3D fish does not come first', () => {
    const { introductions, captions } = introduceAll([]);
    introductions.add('drawing', true);
    introductions.add('3d');
    introductions.update(3);
    expect(captions).toEqual([]);
    introductions.loaded('drawing');
    introductions.update(0.1);
    expect(introductions.isIntroducing('drawing')).toBe(true);

    // One that never loads must not hold up the rest.
    const other = introduceAll([]).introductions;
    other.add('broken', true);
    other.add('3d');
    other.remove('broken');
    other.update(0.1);
    expect(other.isIntroducing('3d')).toBe(true);
  });

  it('takes the caption away with a fish that is released', () => {
    const { introductions, captions } = introduceAll(['a', 'b']);
    introductions.update(0);
    introductions.update(3);
    introductions.remove('a');
    expect(captions).toEqual(['a', null]);
    introductions.update(0.1);
    expect(introductions.isIntroducing('b')).toBe(true);
  });

  it('lets the rest of a large group swim in without an introduction', () => {
    const { introductions } = introduceAll([]);
    const accepted = Array.from({ length: 30 }, (_, i) => introductions.add(`${i}`));
    expect(accepted.filter(Boolean)).toHaveLength(MAX_WAITING);
  });

  it.each([
    ['a TV', 16 / 9, 0.6],
    ['a TV', 16 / 9, 1.4],
    ['an upright phone', 0.5, 1.4],
  ])('drops in from above and fits on %s', (_, aspect, size) => {
    const camera = createCamera(aspect);
    const fish = { width: 1.6 * size, height: size };
    const { introductions } = introduceAll(['a']);
    introductions.update(0);
    const pose = () => introductions.pose(() => planShot(camera, fish, 'left'), HOME)!;
    const edge = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).project(camera);

    const { position: start } = pose();
    expect(edge(start.x, start.y - fish.height / 2, start.z).y).toBeGreaterThan(1);

    let previous = start;
    for (let time = 0; time < 9.9; time += 0.05) {
      introductions.update(0.05);
      const { position, direction } = pose();
      // No jumps, also not on the way home.
      expect(
        Math.hypot(position.x - previous.x, position.y - previous.y, position.z - previous.z),
      ).toBeLessThan(0.7);
      previous = position;
      if (time > 3 && time < 7) {
        const left = edge(position.x - fish.width / 2, position.y, position.z).x;
        const right = edge(position.x + fish.width / 2, position.y, position.z).x;
        expect(left).toBeGreaterThan(-1);
        expect(right).toBeLessThan(1);
        expect(direction).toBe('left');
      }
    }
    expect(previous.x).toBeCloseTo(HOME.x, 1);
    expect(previous.z).toBeCloseTo(HOME.z, 1);
  });
});

describe('who made the fish', () => {
  const base = { id: '1', size: 1, name: 'Nemo', createdAt: '' };
  const drawn: CreatedFish = { ...base, type: 'drawn', image: 'x' };
  const model: CreatedFish = { ...base, type: '3d', bodyColor: '', finColor: '' };

  it('says it in the right words', () => {
    expect(fishCredit({ ...drawn, artist: 'Anya' })).toBe('Drawn by Anya');
    expect(fishCredit({ ...drawn, artist: 'Anya', fromGuest: true })).toBe('Drawn by Anya');
    expect(fishCredit({ ...drawn, fromGuest: true })).toBe('Drawn by a guest');
    expect(fishCredit({ ...model, artist: 'Anya', paintImage: 'x' })).toBe('Painted by Anya');
    expect(fishCredit({ ...model, artist: 'Anya' })).toBe('Made by Anya');
    expect(fishCredit(drawn)).toBeNull();
    expect(fishCredit(model)).toBeNull();
  });
});

describe('recent artists', () => {
  beforeEach(() => localStorage.clear());

  it('keeps the latest names once', () => {
    for (const name of ['A', 'B', 'C', 'D', 'E', ' ', ' a ', 'F']) rememberArtist(name);
    expect(recentArtists()).toEqual(['F', 'a', 'E', 'D', 'C']);
  });

  it('survives broken storage', () => {
    localStorage.setItem('recent-artists', '{"a":1}');
    expect(recentArtists()).toEqual([]);
    localStorage.setItem('recent-artists', 'nonsense');
    expect(recentArtists()).toEqual([]);
  });
});
