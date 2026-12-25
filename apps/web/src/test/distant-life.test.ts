import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  createDistantLife,
  createPassingWay,
  getWater,
  type DistantPose,
} from '../components/Aquarium3D/environment/createDistantLife';
import {
  DISTANT_ANIMALS,
  type DistantAnimalId,
} from '../components/Aquarium3D/environment/distantAnimals';
import { THEME_DISTANT_LIFE, type Passing } from '../components/Aquarium3D/environment/distantLife';
import { AQUARIUM_THEMES } from '../features/aquarium-customization/themeRegistry';
import {
  DEFAULT_AQUARIUM_CUSTOMIZATION,
  type AquariumCustomization,
} from '../features/aquarium-customization/types';

/** The farthest a fish of the aquarium can swim. */
const BACK_OF_TANK = -5;

function createCamera(aspect = 16 / 9) {
  const camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 100);
  camera.position.set(0, 2, 12);
  camera.lookAt(0, 0, 0);
  return camera;
}

const WATER = {
  depths: new THREE.Color(),
  surface: new THREE.Color(),
  hazeRange: { near: 9.5, far: 38 },
  brightness: 1,
};
const look = (themeId: string): AquariumCustomization => ({
  ...DEFAULT_AQUARIUM_CUSTOMIZATION,
  themeId,
});
const createPose = (): DistantPose => ({
  position: new THREE.Vector3(),
  ahead: new THREE.Vector3(),
  lean: 0,
  phase: 0,
  strength: 1,
});

const PASSING = Object.values(THEME_DISTANT_LIFE)
  .flat()
  .filter((group): group is Passing => group.way === 'pass');

it('belongs to themes that exist', () => {
  const ids = AQUARIUM_THEMES.map(({ id }) => id);
  for (const id of Object.keys(THEME_DISTANT_LIFE)) expect(ids).toContain(id);
});

describe.each(Object.keys(DISTANT_ANIMALS) as DistantAnimalId[])('the %s', (id) => {
  it('is a light model without holes in its numbers', () => {
    const geometry = DISTANT_ANIMALS[id].build();
    expect(geometry.index!.count / 3).toBeLessThan(1_600);
    for (const { array } of Object.values(geometry.attributes)) {
      expect(Array.from(array).every(Number.isFinite)).toBe(true);
    }
    geometry.dispose();
  });

  it('is lit from outside', () => {
    const geometry = DISTANT_ANIMALS[id].build();
    const places = geometry.getAttribute('position');
    const normals = geometry.getAttribute('normal');
    // The highest and the lowest point look up and down.
    let [high, low] = [0, 0];
    for (let point = 0; point < places.count; point += 1) {
      if (id === 'jellyfish' && places.getY(point) < 0.1) continue;
      if (places.getY(point) > places.getY(high)) high = point;
      if (places.getY(point) < places.getY(low)) low = point;
    }
    expect(normals.getY(high)).toBeGreaterThan(0);
    if (id !== 'jellyfish') expect(normals.getY(low)).toBeLessThan(0);
    geometry.dispose();
  });
});

describe('the way of whales and dolphins', () => {
  it.each(PASSING)('leads the $animal behind the tank, evenly and out of sight', (group) => {
    const water = getWater(createCamera(), group.z[0]);
    const way = createPassingWay(group);
    const pose = createPose();
    const before = new THREE.Vector3();
    let wasHere = false;
    let visits = 0;
    for (let time = 0; time < 600; time += 1 / 10) {
      const isHere = way.isHere(time);
      if (isHere) {
        for (let member = group.members.length - 1; member >= 0; member -= 1) {
          way.pose(member, time, water, pose);
          expect(pose.position.z).toBeLessThan(BACK_OF_TANK - 5);
        }
        if (wasHere) expect(pose.position.distanceTo(before)).toBeLessThan(0.5);
        else if (time > 0) {
          // It does not appear out of nothing.
          expect(Math.abs(pose.position.x)).toBeGreaterThan(water.halfWidth);
          visits += 1;
        }
        before.copy(pose.position);
      }
      wasHere = isHere;
    }
    expect(visits).toBeGreaterThan(2);
  });

  it('is the same on every screen, also on one that opens later', () => {
    for (const group of PASSING) {
      const water = getWater(createCamera(), group.z[0]);
      const [early, late] = [createPassingWay(group), createPassingWay(group)];
      const [one, other] = [createPose(), createPose()];
      for (let time = 0; time < 300; time += 1) early.isHere(time);
      expect(late.isHere(300)).toBe(early.isHere(300));
      early.pose(0, 300, water, one);
      late.pose(0, 300, water, other);
      expect(other).toEqual(one);
    }
  });
});

describe('life far behind the tank', () => {
  it('comes and goes with its theme', () => {
    const scene = new THREE.Scene();
    const life = createDistantLife(scene);
    const camera = createCamera();
    life.show(look('sunny-reef'), camera, WATER);
    expect(scene.children).toHaveLength(0);

    life.show(look('whale-bay'), camera, WATER);
    life.update(1);
    const [whale] = scene.children;
    expect(whale.visible).toBe(true);
    // A touch goes through it, to the water or a real fish.
    const raycaster = new THREE.Raycaster(camera.position, new THREE.Vector3(0, 0, -1));
    expect(raycaster.intersectObject(whale)).toHaveLength(0);

    // Another evening light or a new decoration does not start the whale again.
    life.show({ ...look('whale-bay'), bubbles: 'none' }, camera, WATER);
    expect(scene.children[0]).toBe(whale);

    life.destroy();
    expect(scene.children).toHaveLength(0);
  });
});
