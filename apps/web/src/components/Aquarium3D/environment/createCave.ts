import * as THREE from 'three';
import { bumps, MeshBuilder } from '../reef/meshBuilder';
import { createReefMaterial } from '../reef/reefMaterial';
import { stoneColor } from '../reef/stone';
import { getSeabedScreenY } from './seabedGeometry';

/** The farthest fish turn at -5. The walls stay behind them, wherever they bulge. */
const WALL_Z = { mouth: -9.5, edge: -6.6, side: -5.9 };
const ROCK = new THREE.Color('#80776c');
/** Light that came through the water. */
const WATER = new THREE.Color('#2f7f8c');
/** Half the width of the mouth on a wide screen, in screen heights. */
const MOUTH_HALF_WIDTH = 0.56;
const MOUTH_HEIGHT = 0.66;

/**
 * The rock around the mouth of a cave, seen from inside. Its shape is planned on
 * the screen, so the reef outside stays in view on a TV and on a phone.
 */
export function buildCave(camera: THREE.PerspectiveCamera): THREE.BufferGeometry {
  camera.updateMatrixWorld();
  const mesh = new MeshBuilder();
  const raycaster = new THREE.Raycaster();
  const screen = new THREE.Vector2();
  const { aspect } = camera;
  const halfWidth = Math.min(MOUTH_HALF_WIDTH, aspect * 0.36);

  mesh.addGrid(
    30,
    120,
    (row, column) => {
      // Along the mouth: from its right foot over the top to its left foot.
      const angle = column * Math.PI;
      const up = Math.sin(angle);
      const side = Math.cos(angle);

      // Uneven, with teeth of rock that hang from the top.
      const uneven =
        1 + 0.13 * bumps(side * 2.3 + 3, up * 2.1, 1) + 0.05 * bumps(side * 7, up * 7, 4);
      const teeth =
        Math.pow(Math.max(0, bumps(side * 17 + 2, 1.7, 0.4)), 1.5) * 0.17 * Math.pow(up, 3);
      const spread = 1 + Math.pow(row, 1.5) * 2.4;
      const x = side * halfWidth * uneven * spread;
      const floor = 1 - getSeabedScreenY(THREE.MathUtils.clamp(x / aspect + 0.5, 0, 1)) - 0.012;
      const y = floor + up * MOUTH_HEIGHT * (uneven - teeth * (1 - row)) * spread;

      // The edge of the mouth is round: it comes forward, then the walls go on.
      const round = Math.min(1, row / 0.2);
      const turn = Math.sin((round * Math.PI) / 2);
      let z = THREE.MathUtils.lerp(WALL_Z.mouth, WALL_Z.edge, turn);
      z = THREE.MathUtils.lerp(z, WALL_Z.side, Math.max(0, (row - 0.2) / 0.8));
      const large = bumps(x * 5, y * 5 + 2, 1.3);
      const small = bumps(x * 13 + 4, y * 13, 2.6);
      const tiny = bumps(x * 31, y * 31 + 7, 0.4);
      z += (large * 1.5 + small * 0.75 + tiny * 0.16) * (0.25 + 0.75 * turn) - 1;

      raycaster.setFromCamera(screen.set((x / aspect) * 2, y * 2 - 1), camera);
      const { origin, direction } = raycaster.ray;
      const point = new THREE.Vector3();
      raycaster.ray.at((THREE.MathUtils.clamp(z, -9.8, -5.3) - origin.z) / direction.z, point);

      // Daylight reaches the edge and fades on the way in. Hollows stay dark.
      const daylight = Math.exp(-row * 4);
      const light = (0.26 + 0.95 * daylight) * (0.78 + 0.4 * large + 0.42 * small + 0.2 * tiny);
      return {
        point,
        finish: {
          color: stoneColor(ROCK, point, Math.max(0.08, light), 0.4).lerp(
            WATER,
            0.1 + 0.14 * daylight,
          ),
          grain: -0.28,
        },
      };
    },
    'sheet',
  );
  return mesh.build();
}

/** Turns the tank into a cave that looks out on a sunny reef. */
export function createCave(scene: THREE.Scene) {
  const material = createReefMaterial({ thin: true });
  // The walls are near. The water outside must not color them.
  material.fog = false;
  let mesh: THREE.Mesh | null = null;
  let shownAspect = 0;

  const remove = () => {
    if (!mesh) return;
    scene.remove(mesh);
    mesh.geometry.dispose();
    mesh = null;
  };

  return {
    show(visible: boolean, camera: THREE.PerspectiveCamera) {
      if (visible && mesh && camera.aspect === shownAspect) return;
      remove();
      if (!visible) return;
      shownAspect = camera.aspect;
      mesh = new THREE.Mesh(buildCave(camera), material);
      mesh.name = 'aquarium-cave';
      mesh.frustumCulled = false;
      mesh.raycast = () => {};
      scene.add(mesh);
    },
    destroy() {
      remove();
      material.dispose();
    },
  };
}
