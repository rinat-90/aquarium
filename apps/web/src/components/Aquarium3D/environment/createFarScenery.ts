import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AquariumCustomization } from '../../../features/aquarium-customization/types';
import { createReefMaterial } from '../reef/reefMaterial';
import { createReefGeometry } from '../reef/reefObjects';
import { getFarBankHeight, getNearBankHeight } from './farGround';
import { FAR_SCENERY, THEME_FAR_SCENERY, type FarPlacement } from './farScenery';

/** The farthest fish turn at -5, so nothing back here gets in front of one. */
const BANK_Z = { near: -8, far: -16 };
/** Through this much water, fewer triangles look the same. */
const DETAIL = 0.3;
/** How much of every object is under the sand, before it is made larger. */
const SUNK = 0.13;
/** On a narrow screen the objects move closer together, but not on top of each other. */
const WIDE_ASPECT = 16 / 9;
const MIN_SQUEEZE = 0.6;

export function getFarPlacements(appearance: AquariumCustomization): FarPlacement[] {
  return THEME_FAR_SCENERY[appearance.themeId ?? ''] ?? FAR_SCENERY[appearance.background];
}

function buildFarGeometry(placements: FarPlacement[], camera: THREE.PerspectiveCamera) {
  camera.updateMatrixWorld();
  const raycaster = new THREE.Raycaster();
  const screen = new THREE.Vector2();
  const position = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const matrix = new THREE.Matrix4();
  const squeeze = THREE.MathUtils.clamp(camera.aspect / WIDE_ASPECT, MIN_SQUEEZE, 1);

  const parts = placements.flatMap(([asset, wideX, bank, scale, rotation, color], index) => {
    const x = wideX * squeeze;
    if (Math.abs(x) > camera.aspect / 2 + 0.15) return [];

    // A little below the top of the bank. The nearer bank may hide the farther one.
    const height =
      bank === 'near'
        ? getNearBankHeight(x) - 0.022
        : Math.max(getFarBankHeight(x) - 0.02, getNearBankHeight(x) - 0.004);
    raycaster.setFromCamera(screen.set((x / camera.aspect) * 2, height * 2 - 1), camera);
    const { origin, direction } = raycaster.ray;
    raycaster.ray.at((BANK_Z[bank] - origin.z) / direction.z, position);

    const geometry = createReefGeometry(asset, color, `far-${index}`, DETAIL);
    // Sunk into the sand and cut off there. A round stone would seem to float.
    const points = geometry.getAttribute('position');
    for (let point = 0; point < points.count; point += 1) {
      points.setY(point, Math.max(0, points.getY(point) - SUNK));
    }
    geometry.applyMatrix4(
      matrix.compose(
        position,
        turn.setFromAxisAngle(up, rotation),
        new THREE.Vector3().setScalar(scale),
      ),
    );
    // The movement grows with the object, and neighbors do not move in step.
    const motion = geometry.getAttribute('motion');
    for (let point = 0; point < motion.count; point += 1) {
      motion.setXY(point, motion.getX(point) * scale, motion.getY(point) + index * 1.7);
    }
    return [geometry];
  });

  const merged = parts.length > 0 ? mergeGeometries(parts) : new THREE.BufferGeometry();
  for (const part of parts) part.dispose();
  return merged;
}

/** Reefs, plants and ruins behind the tank: one mesh, and nobody can touch it. */
export function createFarScenery(scene: THREE.Scene) {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), createReefMaterial({ thin: true }));
  mesh.name = 'aquarium-far-scenery';
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  scene.add(mesh);

  let shown: FarPlacement[] | null = null;
  let shownAspect = 0;

  return {
    show(appearance: AquariumCustomization, camera: THREE.PerspectiveCamera) {
      const placements = getFarPlacements(appearance);
      if (placements === shown && camera.aspect === shownAspect) return;
      shown = placements;
      shownAspect = camera.aspect;
      mesh.geometry.dispose();
      mesh.geometry = buildFarGeometry(placements, camera);
    },

    destroy() {
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}
