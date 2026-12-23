import * as THREE from 'three';
import type { SwimArea } from '@aquarium/aquarium-engine';

// Screen heights, measured down from the top. Fish may come close to the
// surface. Far fish stop where the sand begins and near fish go lower, in front
// of it, so both look like they swim just above the floor.
const SURFACE = 0.07;
const FAR_SAND = 0.86;
const NEAR_SAND = 0.96;

/** The water that is on screen at the far and near glass of the tank. */
export function getVisibleWater(
  camera: THREE.PerspectiveCamera,
  tankDepth: number,
): [far: SwimArea, near: SwimArea] {
  camera.updateMatrixWorld();

  const pointAt = (screenX: number, screenY: number, z: number) => {
    const direction = new THREE.Vector3(screenX * 2 - 1, 1 - screenY * 2, 0.5)
      .unproject(camera)
      .sub(camera.position);
    return direction.multiplyScalar((z - camera.position.z) / direction.z).add(camera.position);
  };

  const areaAt = (z: number, sand: number): SwimArea => {
    const top = pointAt(0, SURFACE, z);
    const bottom = pointAt(1, sand, z);
    // Looking down, the lower edge of the screen is the narrower one.
    const halfWidth = Math.min(Math.abs(top.x), Math.abs(bottom.x));
    return { minX: -halfWidth, maxX: halfWidth, minY: bottom.y, maxY: top.y };
  };

  return [areaAt(-tankDepth / 2, FAR_SAND), areaAt(tankDepth / 2, NEAR_SAND)];
}
