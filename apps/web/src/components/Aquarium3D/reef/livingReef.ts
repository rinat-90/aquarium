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
