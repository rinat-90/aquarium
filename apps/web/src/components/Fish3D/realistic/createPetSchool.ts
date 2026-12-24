import * as THREE from 'three';
import type { Fish3DModel, SwimPose } from '../fish3DModel';
import { createFishParts, type FishKind } from './createRealisticFish';
import { noise } from './fishTextures';

export type SchoolPlace = { x: number; y: number; z: number; size: number };

/** One of the school up close has the size of any other fish. */
const CLOSE_UP: SchoolPlace[] = [{ x: 0, y: 0, z: 0, size: 1 }];

/**
 * A few small fish that live as one: one name, one meal, one painting. They keep
 * their places next to each other, and each of them turns and beats on its own.
 */
export function createPetSchool(kind: FishKind, places: SchoolPlace[]): Fish3DModel {
  const { shapes, materials, ...parts } = createFishParts(kind);

  const beats = new THREE.InstancedBufferAttribute(
    new Float32Array(places.flatMap((_, i) => [noise(i, 21) * 6.28, noise(i, 22) * 6.28])),
    2,
  );
  const makeMesh = (shape: THREE.BufferGeometry, material: THREE.Material, name: string) => {
    const geometry = new THREE.BufferGeometry().copy(shape);
    geometry.setAttribute('aBeat', beats);
    const mesh = new THREE.InstancedMesh(geometry, material, places.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.name = name;
    return mesh;
  };
  const body = makeMesh(shapes.body, materials.skin, 'fish-paintable-body');
  const eyes = makeMesh(shapes.eyes, materials.eye, 'fish-eyes');
  const fins = makeMesh(shapes.fins, materials.fin, 'fish-fins');
  const meshes = [body, eyes, fins];

  const group = new THREE.Group();
  group.add(...meshes);
  group.rotation.y = -0.18;

  const headings = places.map(() => 0);
  let shown = places;
  let lastClock: number | null = null;

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const angles = new THREE.Euler(0, 0, 0, 'YXZ');
  const scale = new THREE.Vector3();

  const place = (clock: number, pitch: number) => {
    shown.forEach(({ x, y, z, size }, i) => {
      // Up close it holds still for the brush.
      const roams = shown === places ? 1 : 0;
      const pace = 0.12 + noise(i, 23) * 0.06;
      const start = noise(i, 24) * 6.28;
      position.set(
        x + roams * 0.3 * Math.sin(clock * pace + start),
        y + roams * 0.17 * Math.sin(clock * pace * 1.4 + start * 2),
        z + roams * 0.2 * Math.sin(clock * pace * 0.8 + start * 3),
      );
      const glance = roams * 0.12 * Math.sin(clock * pace * 0.9 + start * 4);
      angles.set(0, roams * headings[i] + glance, pitch);
      matrix.compose(position, rotation.setFromEuler(angles), scale.setScalar(size));
      for (const mesh of meshes) mesh.setMatrixAt(i, matrix);
    });
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
  };

  /** How much room they take, for touches and the camera. They may roam a little further. */
  const measure = () => {
    for (const mesh of meshes) {
      mesh.computeBoundingBox();
      mesh.computeBoundingSphere();
      if (shown === places) mesh.boundingSphere!.radius += 0.5;
    }
  };

  place(0, 0);
  measure();

  return {
    group,
    body,
    ...parts.model,
    swim: (pose: SwimPose) => {
      parts.model.swim(pose);
      const { finPhase: clock, heading = 0, pitch = 0 } = pose;
      const delta = lastClock === null ? Infinity : Math.max(0, clock - lastClock);
      lastClock = clock;
      headings.forEach((own, i) => {
        // Some notice a turn a moment later than others.
        const share = 1 - Math.exp(-delta * (0.7 + noise(i, 25) * 1.6));
        headings[i] = own + (heading - own) * share;
      });
      place(clock, pitch);
    },
    showCloseUp: (closeUp) => {
      shown = closeUp ? CLOSE_UP : places;
      for (const mesh of meshes) mesh.count = shown.length;
      place(lastClock ?? 0, 0);
      measure();
    },
    dispose: () => {
      parts.dispose();
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
    },
  };
}
