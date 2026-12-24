import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { toEngineSpecies } from '@aquarium/aquarium-engine';
import { createThreeModelFish } from '../components/Aquarium3D/ThreeModelFish';
import { createFishModel } from '../components/Fish3D/createFishModel';
import { FISH_SPECIES } from '../config/fishSpecies';

beforeAll(() => {
  // jsdom has no canvas, and nothing is painted here.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    {} as unknown as RenderingContext,
  );
});
afterAll(() => vi.restoreAllMocks());

const forwardOf = (school: THREE.InstancedMesh, index: number) => {
  const matrix = new THREE.Matrix4();
  school.getMatrixAt(index, matrix);
  return new THREE.Vector3(1, 0, 0).transformDirection(matrix);
};

describe.each(['betta', 'goldfish', 'neon-tetras'] as const)('the %s', (species) => {
  it('has clean shapes and its own way to swim', () => {
    const { fish } = createFishModel(species, '#ffffff', '#ffffff');
    fish.group.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      const { position, normal } = part.geometry.attributes;
      for (const { array } of [position, normal]) {
        expect(Array.from(array as Float32Array).every(Number.isFinite)).toBe(true);
      }
    });
    expect(toEngineSpecies(species)).toBe(species);
    fish.dispose();
  });
});

describe('a school of neon tetras', () => {
  const makeSchool = () => {
    const neon = FISH_SPECIES['neon-tetras'];
    return createThreeModelFish(neon.bodyColor, neon.finColor, undefined, 1, neon.id);
  };
  const bodiesOf = (group: THREE.Group) =>
    group.getObjectByName('fish-paintable-body') as THREE.InstancedMesh;

  it.each(['left', 'right'] as const)('looks to the %s, each fish by itself', (direction) => {
    const school = makeSchool();
    const way = direction === 'left' ? -1 : 1;
    for (let i = 0; i < 300; i += 1) {
      // The aquarium points the noses up before each step.
      school.group.rotation.z = 0.2;
      school.update(i * 0.1, 1, direction, 0, way);
    }
    // The school itself never turns over, or its fish would swap places.
    expect(school.group.rotation.y).toBe(0);
    const bodies = bodiesOf(school.group);
    expect(bodies.count).toBeGreaterThan(4);
    for (let i = 0; i < bodies.count; i += 1) {
      const forward = forwardOf(bodies, i);
      expect(forward.x * way).toBeGreaterThan(0.8);
      expect(forward.y).toBeGreaterThan(0.1);
    }
    school.destroy();
  });

  it('can be touched where one of its fish is', () => {
    const { fish } = createFishModel('neon-tetras', '#ffffff', '#ffffff');
    fish.group.updateMatrixWorld(true);
    const bodies = bodiesOf(fish.group);
    const matrix = new THREE.Matrix4();
    bodies.getMatrixAt(bodies.count - 1, matrix);
    const spot = new THREE.Vector3().setFromMatrixPosition(matrix);
    bodies.localToWorld(spot);
    const ray = new THREE.Raycaster(spot.setZ(10), new THREE.Vector3(0, 0, -1));
    expect(ray.intersectObject(fish.group).length).toBeGreaterThan(0);
    fish.dispose();
  });

  it('shows one large fish to paint on, and all of them again after that', () => {
    const { fish } = createFishModel('neon-tetras', '#ffffff', '#ffffff');
    const bodies = bodiesOf(fish.group);
    const all = bodies.count;
    const matrix = new THREE.Matrix4();
    fish.showCloseUp!(true);
    expect(bodies.count).toBe(1);
    bodies.getMatrixAt(0, matrix);
    expect(matrix.getMaxScaleOnAxis()).toBeCloseTo(1);
    fish.showCloseUp!(false);
    expect(bodies.count).toBe(all);
    fish.dispose();
  });
});
