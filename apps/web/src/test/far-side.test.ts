import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createFarScenery } from '../components/Aquarium3D/environment/createFarScenery';
import { createFishSchool } from '../components/Aquarium3D/environment/createFishSchool';
import {
  createSchoolPath,
  LONGEST_LAG,
  TURNING_ROOM,
} from '../components/Aquarium3D/environment/schoolPath';
import { createRandom } from '../components/Aquarium3D/reef/meshBuilder';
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

describe('the scenery behind the tank', () => {
  it.each(AQUARIUM_THEMES.map(({ id }) => id))('stays light and far away in %s', (themeId) => {
    const theme = AQUARIUM_THEMES.find(({ id }) => id === themeId)!;
    const appearance: AquariumCustomization = {
      ...DEFAULT_AQUARIUM_CUSTOMIZATION,
      ...theme.appearance,
      themeId,
    };
    const scene = new THREE.Scene();
    const scenery = createFarScenery(scene);
    for (const aspect of [16 / 9, 9 / 19]) {
      scenery.show(appearance, createCamera(aspect));
      const { geometry } = scene.children[0] as THREE.Mesh;
      geometry.computeBoundingBox();
      expect(geometry.index!.count / 3).toBeLessThan(32_000);
      expect(Array.from(geometry.getAttribute('position').array).every(Number.isFinite)).toBe(true);
      expect(geometry.boundingBox!.max.z).toBeLessThan(BACK_OF_TANK);
    }
    scenery.destroy();
    expect(scene.children).toHaveLength(0);
  });
});

describe('the way of a school', () => {
  const water = { halfWidth: 14, minY: -2, maxY: 3, minZ: -11.5, maxZ: -8 };

  it('starts out of sight, swims in, and never jumps', () => {
    const path = createSchoolPath(water, createRandom(5));
    const point = { x: 0, y: 0, z: 0 };
    for (const lag of [0, 3, LONGEST_LAG]) {
      expect(path.at(lag, point).x).toBeLessThan(-water.halfWidth);
    }

    const before = { ...path.at(2, point) };
    let seen = false;
    for (let frame = 0; frame < 60 * 600; frame += 1) {
      path.update(1 / 60);
      path.at(2, point);
      const moved = Math.hypot(point.x - before.x, point.y - before.y, point.z - before.z);
      expect(moved).toBeLessThan(0.03);
      Object.assign(before, point);
      if (Math.abs(point.x) < water.halfWidth) seen = true;
      expect(Math.abs(point.x)).toBeLessThan(water.halfWidth * 1.3 + 8);
    }
    expect(seen).toBe(true);
  });

  it('never turns too close to the tank, whatever way it takes', () => {
    const point = { x: 0, y: 0, z: 0 };
    let nearest = -Infinity;
    for (let seed = 1; seed <= 60; seed += 1) {
      const path = createSchoolPath(water, createRandom(seed));
      for (let step = 0; step < 10 * 600; step += 1) {
        path.update(1 / 10);
        nearest = Math.max(nearest, path.at(2, point).z);
      }
    }
    expect(nearest).toBeLessThanOrEqual(water.maxZ + TURNING_ROOM);
  });
});

describe('the school of small fish', () => {
  it('always stays behind the fish of the aquarium', () => {
    const scene = new THREE.Scene();
    const school = createFishSchool(scene, createCamera());
    const mesh = scene.children[0] as THREE.Mesh;
    const places = mesh.geometry.getAttribute('aPlace');

    let nearest = -Infinity;
    for (let frame = 0; frame < 20 * 600; frame += 1) {
      school.update(1 / 20, 0);
      for (let fish = 0; fish < places.count; fish += 1) {
        nearest = Math.max(nearest, places.getZ(fish));
      }
    }
    expect(nearest).toBeLessThan(BACK_OF_TANK);

    // A touch goes through them, to the water or a real fish.
    const raycaster = new THREE.Raycaster(new THREE.Vector3(0, 0, 12), new THREE.Vector3(0, 0, -1));
    expect(raycaster.intersectObject(mesh)).toHaveLength(0);
    school.destroy();
  });

  it('draws fewer fish on slow devices', () => {
    const scene = new THREE.Scene();
    const school = createFishSchool(scene, createCamera());
    const { geometry } = scene.children[0] as THREE.Mesh<THREE.InstancedBufferGeometry>;
    const all = geometry.instanceCount;
    school.setQuality('low');
    expect(geometry.instanceCount).toBeLessThan(all);
    school.setQuality('high');
    expect(geometry.instanceCount).toBe(all);
  });
});
