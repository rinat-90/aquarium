import * as THREE from 'three';
import {
  buildAnemone,
  buildBrainCoral,
  buildFingerCoral,
  buildPlateCoral,
  buildSeaFan,
  buildStaghornCoral,
  buildTubeSponge,
} from './corals';
import { createRandom, MeshBuilder } from './meshBuilder';
import { addBoulder } from './stone';

type Growth = [
  build: (mesh: MeshBuilder, color: THREE.Color, seed: number) => void,
  color: string,
  x: number,
  y: number,
  z: number,
  scale: number,
  lean: number,
];

/** A rock covered with many kinds of coral, still drawn as a single object. */
const GROWTHS: Growth[] = [
  [buildStaghornCoral, '#cfa27c', -0.32, 0.84, -0.1, 0.52, 0.2],
  [buildSeaFan, '#c0397a', 0.42, 0.72, -0.2, 0.4, -0.25],
  [buildTubeSponge, '#d9792b', 0.1, 0.78, 0.08, 0.36, 0],
  [buildBrainCoral, '#9aa552', 0.4, 0.42, 0.34, 0.34, -0.5],
  [buildPlateCoral, '#a9905f', -0.05, 0.4, 0.42, 0.36, 0.1],
  [buildFingerCoral, '#a678c8', -0.62, 0.36, 0.26, 0.4, 0.45],
  [buildStaghornCoral, '#e6dcc8', 0.8, 0.26, 0.12, 0.42, -0.4],
  [buildAnemone, '#e08aa8', 0.16, 0.02, 0.55, 0.38, 0],
];

/** Corals on the rock are small on the screen and need fewer triangles. */
const SMALL_CORAL_DETAIL = 0.6;

export function buildLivingReef(
  mesh: MeshBuilder,
  color: THREE.Color,
  seed: number,
  detail: number,
) {
  const random = createRandom(seed);
  const stones: [x: number, y: number, z: number, width: number, height: number][] = [
    [-0.1, 0.32, -0.1, 0.62, 0.56],
    [-0.6, 0.12, 0.02, 0.4, 0.34],
    [0.56, 0.16, 0, 0.44, 0.4],
    [0.05, 0.04, 0.32, 0.4, 0.26],
  ];
  for (const [x, y, z, width, height] of stones) {
    addBoulder(mesh, color, {
      center: new THREE.Vector3(x, y, z),
      size: new THREE.Vector3(width, height, width * 0.72),
      seed: random.between(0, 50),
      growth: 1,
    });
  }

  const transform = new THREE.Matrix4();
  for (const [build, growthColor, x, y, z, scale, lean] of GROWTHS) {
    const growth = new MeshBuilder(detail * SMALL_CORAL_DETAIL);
    build(growth, new THREE.Color(growthColor), Math.floor(random.between(0, 900)));
    transform.compose(
      new THREE.Vector3(x + random.between(-0.05, 0.05), y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, random.between(-0.5, 0.5), lean)),
      new THREE.Vector3().setScalar(scale * random.between(0.9, 1.12)),
    );
    mesh.addObject(growth, transform);
  }
}

const TOWER_COLORS = [
  '#e0708f',
  '#7fa64a',
  '#8f7fd6',
  '#e58a45',
  '#e9e2d2',
  '#4f9a86',
  '#c95a9c',
  '#d9b04a',
];

const TOWER_CORALS = [
  buildStaghornCoral,
  buildBrainCoral,
  buildFingerCoral,
  buildTubeSponge,
  buildAnemone,
  buildBrainCoral,
  buildTubeSponge,
];
const TOWER_CORAL_DETAIL = 0.28;

/** A tall wall of coral: hardly any rock can be seen between the colonies. */
export function buildCoralTower(
  mesh: MeshBuilder,
  color: THREE.Color,
  seed: number,
  detail: number,
) {
  const random = createRandom(seed);
  const stones: [x: number, y: number, z: number, width: number, height: number][] = [
    [0, 0.35, 0, 0.72, 0.55],
    [0.06, 1.0, -0.08, 0.52, 0.55],
    [0.12, 1.6, -0.12, 0.34, 0.46],
  ];
  for (const [x, y, z, width, height] of stones) {
    addBoulder(mesh, color, {
      center: new THREE.Vector3(x, y, z),
      size: new THREE.Vector3(width, height, width * 0.7),
      seed: random.between(0, 50),
      growth: 1,
    });
  }

  const transform = new THREE.Matrix4();
  const colonies = 15;
  for (let index = 0; index < colonies; index++) {
    // Wind upward around the side that faces the viewer.
    const up = index / (colonies - 1);
    const around = Math.sin(index * 2.399963) * 1.25;
    const width = 0.78 * (1 - up * 0.68);
    const growth = new MeshBuilder(detail * TOWER_CORAL_DETAIL);
    TOWER_CORALS[index % TOWER_CORALS.length](
      growth,
      new THREE.Color(TOWER_COLORS[(index * 3 + seed) % TOWER_COLORS.length]),
      Math.floor(random.between(0, 900)),
    );
    transform.compose(
      new THREE.Vector3(
        0.12 * up + Math.sin(around) * width,
        0.05 + up * 1.86,
        Math.cos(around) * width * 0.62 - up * 0.1,
      ),
      new THREE.Quaternion().setFromEuler(
        new THREE.Euler(
          0.75 * (1 - up),
          random.between(-0.6, 0.6),
          -around * 0.62 * (1 - up * 0.5),
        ),
      ),
      new THREE.Vector3().setScalar(random.between(0.5, 0.64)),
    );
    mesh.addObject(growth, transform);
  }
}
