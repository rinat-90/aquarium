import * as THREE from 'three';
import { bumps, createRandom, type MeshBuilder } from './meshBuilder';

const ALGAE = new THREE.Color('#5d7f3a');
const CRUST = new THREE.Color('#9a4f7d');
const STONE = new THREE.Color('#8b857b');
const CREAM = new THREE.Color('#cdbf98');
const FROST = new THREE.Color('#e6f3f8');

/** Old underwater stone: mottled, darker in dents, with patches of living crust. */
export function stoneColor(
  color: THREE.Color,
  point: THREE.Vector3,
  light: number,
  growth: number,
) {
  const { x, y, z } = point;
  const mottle = bumps(x * 6, y * 6, z * 6);
  const patch = bumps(x * 2.3 + 7, y * 2.3, z * 2.3);
  const speck = bumps(x * 19, y * 19 + 3, z * 19);
  const result = color.clone().multiplyScalar(1 + mottle * 0.22 + speck * 0.12);
  result.lerp(ALGAE, growth * THREE.MathUtils.smoothstep(patch, 0.2, 0.6) * 0.6);
  result.lerp(CRUST, growth * THREE.MathUtils.smoothstep(-patch, 0.25, 0.65) * 0.55);
  result.lerp(CREAM, growth * THREE.MathUtils.smoothstep(speck, 0.45, 0.8) * 0.45);
  return result.multiplyScalar(light);
}

type Boulder = {
  center: THREE.Vector3;
  size: THREE.Vector3;
  seed: number;
  growth: number;
  /** White frost on top, from 0 to 1. */
  frost?: number;
};

export function addBoulder(mesh: MeshBuilder, color: THREE.Color, boulder: Boulder) {
  const { center, size, seed, growth, frost = 0 } = boulder;
  mesh.addGrid(
    20,
    32,
    (row, column) => {
      const fall = row * Math.PI;
      const angle = column * Math.PI * 2;
      const direction = new THREE.Vector3(
        Math.sin(fall) * Math.cos(angle),
        Math.cos(fall),
        Math.sin(fall) * Math.sin(angle),
      );
      const { x, y, z } = direction;
      const large = bumps(x * 1.6 + seed, y * 1.6, z * 1.6);
      const small = bumps(x * 4.3, y * 4.3 + seed, z * 4.3);
      const tiny = bumps(x * 9, y * 9, z * 9 + seed);
      const settled = THREE.MathUtils.smoothstep(y + small * 0.3 + tiny * 0.22, 0.34, 0.72) * frost;
      const radius = 1 + large * 0.24 + small * 0.13 + tiny * 0.05 + settled * 0.035;
      const point = direction.clone().multiplyScalar(radius).multiply(size).add(center);
      // Dents and the side facing the floor get less light.
      const light = (0.62 + 0.38 * y) * (0.8 + small * 0.35 + tiny * 0.2);
      return {
        point,
        finish: {
          color: stoneColor(color, point.clone().addScalar(seed), light, growth).lerp(
            FROST,
            settled * 0.9,
          ),
          grain: -1 + settled * 0.75,
        },
      };
    },
    'down',
  );
}

/** A pile of weathered rocks. Bright picked colors are muted, so it still looks like stone. */
export function buildRocks(mesh: MeshBuilder, picked: THREE.Color, seed: number) {
  const color = picked.clone().lerp(STONE, 0.45);
  const random = createRandom(seed);
  const stones: [x: number, y: number, z: number, size: number][] = [
    [-0.4, 0.14, 0.02, 0.36],
    [0.08, 0.26, -0.14, 0.47],
    [0.5, 0.1, 0.02, 0.31],
    [0.14, 0.03, 0.3, 0.23],
    [-0.18, 0.0, 0.32, 0.15],
  ];
  for (const [x, y, z, size] of stones) {
    addBoulder(mesh, color, {
      center: new THREE.Vector3(x, y, z),
      size: new THREE.Vector3(
        size * random.between(0.95, 1.2),
        size * random.between(0.72, 0.95),
        size * random.between(0.8, 1),
      ),
      seed: random.between(0, 50),
      growth: 0.55,
    });
  }
}

/** A rock arch, hollowed by the current, that fish can be seen through. */
export function buildReefArch(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  mesh.addGrid(
    44,
    18,
    (row, column) => {
      const along = row * Math.PI;
      const around = column * Math.PI * 2;
      const foot = Math.pow(Math.abs(Math.cos(along)), 3);
      const middle = new THREE.Vector3(-Math.cos(along) * 0.84, Math.sin(along) * 1.18 - 0.14, 0);
      const outward = new THREE.Vector3(-Math.cos(along), Math.sin(along) * 0.9, 0).normalize();
      const direction = outward
        .clone()
        .multiplyScalar(Math.cos(around))
        .add(new THREE.Vector3(0, 0, Math.sin(around)));
      const rough = middle.clone().addScaledVector(direction, 0.24);
      const large = bumps(rough.x * 3.4 + seed, rough.y * 3.4, rough.z * 3.4);
      const small = bumps(rough.x * 8, rough.y * 8 + seed, rough.z * 8);
      const tiny = bumps(rough.x * 17 + seed, rough.y * 17, rough.z * 17);
      const radius = (0.21 + foot * 0.13) * (1 + large * 0.34 + small * 0.2 + tiny * 0.09);
      const point = middle.addScaledVector(direction, radius);
      const light = (0.66 + 0.34 * direction.y) * (0.82 + small * 0.3 + tiny * 0.22);
      return {
        point,
        finish: {
          color: stoneColor(color, point.clone().addScalar(seed), light, 0.8),
          grain: -1,
        },
      };
    },
    'down',
  );
}

type Block = {
  center: THREE.Vector3;
  size: THREE.Vector3;
  turn?: number;
  seed: number;
};

/** A hand-cut block with worn edges. */
function addBlock(mesh: MeshBuilder, color: THREE.Color, block: Block) {
  const rotation = new THREE.Matrix4().makeRotationZ(block.turn ?? 0);
  mesh.addGrid(
    8,
    16,
    (row, column) => {
      const fall = row * Math.PI;
      const angle = column * Math.PI * 2 + Math.PI / 4;
      const round = new THREE.Vector3(
        Math.sin(fall) * Math.cos(angle),
        Math.cos(fall),
        Math.sin(fall) * Math.sin(angle),
      );
      // A high power norm squares a sphere into a block with soft corners.
      const norm = Math.pow(
        Math.abs(round.x) ** 9 + Math.abs(round.y) ** 9 + Math.abs(round.z) ** 9,
        1 / 9,
      );
      const local = round.clone().divideScalar(norm);
      const wear = bumps(local.x * 2.4 + block.seed, local.y * 2.4, local.z * 2.4);
      const point = local
        .clone()
        .multiplyScalar(1 + wear * 0.06)
        .multiply(block.size)
        .applyMatrix4(rotation)
        .add(block.center);
      const light = (0.68 + 0.32 * local.y) * (0.9 + wear * 0.25);
      return {
        point,
        finish: { color: stoneColor(color, point, light, 0.6), grain: -0.8 },
      };
    },
    'down',
  );
}

export type Column = {
  x: number;
  /** Where it stands, when that is not the ground. */
  y?: number;
  z: number;
  height: number;
  broken: boolean;
  seed: number;
  /** 1 is a thick column. */
  width?: number;
  /** Only the shaft, for builders that add their own base and top. */
  shaftOnly?: boolean;
};

export function addColumn(mesh: MeshBuilder, color: THREE.Color, column: Column) {
  const { x, y: foot = 0, z, height, broken, seed, width: thick = 1, shaftOnly } = column;
  const block = (y: number, width: number, thickness: number) =>
    addBlock(mesh, color, {
      center: new THREE.Vector3(x, foot + y, z),
      size: new THREE.Vector3(width * thick, thickness, width * thick),
      seed: seed + y,
    });

  if (!shaftOnly) {
    block(-0.02, 0.3, 0.1);
    block(0.13, 0.245, 0.055);
  }
  if (!broken && !shaftOnly) {
    block(height + 0.05, 0.235, 0.055);
    block(height + 0.16, 0.3, 0.07);
  }

  const onShaft = (along: number, turn: number, inward = 1) => {
    const angle = turn * Math.PI * 2;
    const flute = Math.pow(Math.abs(Math.sin(angle * 7)), 0.6);
    const chip = bumps(Math.cos(angle) * 2 + seed, along * height * 4, Math.sin(angle) * 2);
    const drumJoint = Math.pow(Math.abs(Math.cos(along * height * Math.PI * 1.9)), 40);
    const radius =
      thick *
      (0.2 - along * 0.025) *
      (0.92 + flute * 0.08) *
      (1 - drumJoint * 0.05) *
      (1 - Math.max(0, chip - 0.45) * 0.4) *
      inward;
    const jagged = broken
      ? thick * along ** 6 * (Math.sin(angle * 2 + seed) * 0.11 + Math.sin(angle * 5) * 0.045)
      : 0;
    const point = new THREE.Vector3(
      x + Math.cos(angle) * radius,
      foot + 0.15 + along * (height - 0.15) + jagged * (0.3 + 0.7 * inward),
      z + Math.sin(angle) * radius,
    );
    const light = (0.55 + flute * 0.4) * (1 - drumJoint * 0.4) * (0.75 + along * 0.3);
    return {
      point,
      finish: { color: stoneColor(color, point, light, 0.65), grain: -0.7 },
    };
  };
  mesh.addGrid(Math.round(height * 12), 42, (row, turn) => onShaft(row, turn), 'up');
  // The top is a part of its own, so it stays flat however few rows the shaft has.
  if (broken) mesh.addGrid(1, 42, (row, turn) => onShaft(1, turn, 1 - row * 0.95), 'up');
}

/** A broken column with fallen pieces at its foot. */
export function buildRuinColumn(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);
  addColumn(mesh, color, { x: 0, z: 0, height: 1.75, broken: true, seed: random.between(0, 9) });
  addBlock(mesh, color, {
    center: new THREE.Vector3(0.48, 0.05, 0.14),
    size: new THREE.Vector3(0.19, 0.13, 0.16),
    turn: 0.35,
    seed: 3,
  });
  addBlock(mesh, color, {
    center: new THREE.Vector3(-0.42, 0, 0.2),
    size: new THREE.Vector3(0.13, 0.1, 0.12),
    turn: -0.25,
    seed: 5,
  });
}

/** Two columns that still carry a round arch. */
export function buildRuinArch(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const height = 1.35;
  const half = 0.78;
  for (const side of [-1, 1]) {
    addColumn(mesh, color, { x: side * half, z: 0, height, broken: false, seed: seed + side });
  }

  const stones = 11;
  for (let stone = 0; stone < stones; stone++) {
    const angle = ((stone + 0.5) / stones) * Math.PI;
    const isKeystone = stone === (stones - 1) / 2;
    const radius = half + (isKeystone ? 0.03 : 0);
    addBlock(mesh, color, {
      center: new THREE.Vector3(
        -Math.cos(angle) * radius,
        height + 0.24 + Math.sin(angle) * radius,
        0,
      ),
      size: new THREE.Vector3(isKeystone ? 0.25 : 0.2, 0.118, 0.22),
      turn: Math.PI - angle,
      seed: seed + stone * 1.7,
    });
  }
}
