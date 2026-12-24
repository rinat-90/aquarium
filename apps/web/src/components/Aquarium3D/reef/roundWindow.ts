import * as THREE from 'three';
import type { Finish, MeshBuilder } from './meshBuilder';

type FinishAt = (point: THREE.Vector3, up: number) => Finish;

/** Two directions along a window that looks outward. */
function sidesOf(outward: THREE.Vector3) {
  const across = new THREE.Vector3(0, 1, 0).cross(outward);
  if (across.lengthSq() < 0.01) across.set(1, 0, 0);
  across.normalize();
  return { across, upward: outward.clone().cross(across).normalize() };
}

export function addRing(
  mesh: MeshBuilder,
  ring: {
    center: THREE.Vector3;
    outward: THREE.Vector3;
    radius: number;
    thick: number;
    finishAt: FinishAt;
  },
) {
  const { center, outward, radius, thick, finishAt } = ring;
  const { across, upward } = sidesOf(outward);
  mesh.addGrid(
    8,
    24,
    (row, column) => {
      const around = column * Math.PI * 2;
      const tube = row * Math.PI * 2;
      const spoke = across
        .clone()
        .multiplyScalar(Math.cos(around))
        .addScaledVector(upward, Math.sin(around));
      const point = center
        .clone()
        .addScaledVector(spoke, radius + Math.cos(tube) * thick)
        .addScaledVector(outward, Math.sin(tube) * thick);
      return { point, finish: finishAt(point, spoke.y * 0.6 + 0.3) };
    },
    'up',
  );
}

/** Glass in a metal ring. */
export function addRoundWindow(
  mesh: MeshBuilder,
  window: {
    center: THREE.Vector3;
    outward: THREE.Vector3;
    size: number;
    glass: THREE.Color;
    glow: number;
    finishAt: FinishAt;
  },
) {
  const { center, outward, size, glass, glow, finishAt } = window;
  addRing(mesh, { center, outward, radius: size, thick: size * 0.24, finishAt });

  const { across, upward } = sidesOf(outward);
  const middle = center.clone().addScaledVector(outward, size * 0.02);
  const first = mesh.addPoint(middle, { color: glass, glow });
  const steps = 18;
  for (let step = 0; step < steps; step += 1) {
    const angle = (step / steps) * Math.PI * 2;
    mesh.addPoint(
      middle
        .clone()
        .addScaledVector(across, Math.cos(angle) * size)
        .addScaledVector(upward, Math.sin(angle) * size),
      { color: glass.clone().multiplyScalar(0.55), glow: glow * 0.8 },
    );
  }
  for (let step = 0; step < steps; step += 1) {
    mesh.addTriangle(first, first + 1 + step, first + 1 + ((step + 1) % steps));
  }
}
