import * as THREE from 'three';
import { bumps, createRandom, type Finish, type MeshBuilder } from './meshBuilder';
import { addRing, addRoundWindow } from './roundWindow';
import { addSculpture, ball, box } from './sculpture';

const ALGAE = new THREE.Color('#5f7f3a');
const RUST = new THREE.Color('#8f4a26');
const LAMP = new THREE.Color('#ffc766');

const HALF_LENGTH = 1.2;
const RADIUS = 0.4;
const AXIS_Y = 0.4;

/** Radius of the hull. `along` runs from the stern (-1) to the nose (1). */
function hullRadius(along: number) {
  const end = along > 0.3 ? (along - 0.3) / 0.7 : along < -0.1 ? (-0.1 - along) / 0.9 : 0;
  return (
    RADIUS * Math.pow(Math.max(0, 1 - Math.pow(end, along > 0 ? 2.3 : 2)), along > 0 ? 0.5 : 0.72)
  );
}

/** A small old submarine that has lain on the sand for a long time. Its lamps still burn. */
export function buildSubmarine(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);

  /** Paint with streaks of rust below the seams and algae on top. */
  const paint = (point: THREE.Vector3, up: number, light = 1): Finish => {
    const { x, y, z } = point;
    const rust = bumps(x * 4 + seed, y * 1.6, z * 4) + bumps(x * 15, y * 3, z * 15) * 0.35;
    const green = bumps(x * 3.4, y * 3 + seed, z * 3.4);
    return {
      color: color
        .clone()
        .multiplyScalar(1 + bumps(x * 18, y * 18, z * 18) * 0.08)
        .lerp(RUST, THREE.MathUtils.smoothstep(rust, 0.25, 0.85) * 0.75)
        .lerp(ALGAE, THREE.MathUtils.smoothstep(up * 0.6 + green, 0.45, 1.05) * 0.75)
        .multiplyScalar(light * (0.74 + 0.3 * up)),
      grain: -0.22,
    };
  };

  const SEAMS = [-0.62, -0.3, 0.06, 0.4, 0.68];
  mesh.addGrid(
    52,
    32,
    (row, column) => {
      const along = 1 - row * 2;
      const angle = column * Math.PI * 2;
      const seam = Math.min(...SEAMS.map((place) => Math.abs(along - place)));
      const dent = bumps(along * 3 + seed, Math.cos(angle) * 1.5, Math.sin(angle) * 1.5) * 0.008;
      // Plates overlap in raised hoops.
      const radius = Math.max(0.004, hullRadius(along) + (seam < 0.022 ? 0.013 : 0) + dent);
      const point = new THREE.Vector3(
        along * HALF_LENGTH,
        AXIS_Y + Math.cos(angle) * radius,
        Math.sin(angle) * radius,
      );
      return {
        point,
        finish: paint(point, Math.cos(angle), seam < 0.05 && seam > 0.022 ? 0.72 : 1),
      };
    },
    'down',
  );

  // Portholes with a warm light behind them, on both sides and in the nose.
  const brass = new THREE.Color('#b88a45');
  const brassAt = (point: THREE.Vector3, up: number): Finish => ({
    color: brass
      .clone()
      .lerp(ALGAE, Math.max(0, bumps(point.x * 9, point.y * 9 + seed, point.z * 9)) * 0.6)
      .multiplyScalar(0.7 + up * 0.35),
    grain: -0.2,
  });
  const addPorthole = (center: THREE.Vector3, outward: THREE.Vector3, size: number) =>
    addRoundWindow(mesh, { center, outward, size, glass: LAMP, glow: 0.95, finishAt: brassAt });
  for (const side of [-1, 1]) {
    for (const along of [-0.46, -0.12, 0.23]) {
      const angle = 1.28;
      const outward = new THREE.Vector3(0, Math.cos(angle), Math.sin(angle) * side);
      const center = new THREE.Vector3(along * HALF_LENGTH, AXIS_Y, 0).addScaledVector(
        outward,
        hullRadius(along) + 0.006,
      );
      addPorthole(center, outward, 0.125);
    }
  }

  // Rivets along the hoops.
  for (const place of SEAMS) {
    const count = 22;
    for (let rivet = 0; rivet < count; rivet += 1) {
      const angle = (rivet / count) * Math.PI * 2;
      const outward = new THREE.Vector3(0, Math.cos(angle), Math.sin(angle));
      const center = new THREE.Vector3(place * HALF_LENGTH, AXIS_Y, 0).addScaledVector(
        outward,
        hullRadius(place) + 0.008,
      );
      const finish = paint(center, Math.cos(angle), 1.15);
      mesh.addTube(
        [
          { center, radius: 0.017, finish },
          { center: center.clone().addScaledVector(outward, 0.01), radius: 0.011, finish },
        ],
        5,
      );
    }
  }

  // The tower, its rim and hatch, and the fins are cut from one shape.
  const deck = AXIS_Y + RADIUS;
  addSculpture(mesh, {
    min: [-1.24, -0.12, -0.56],
    max: [0.82, deck + 0.46, 0.56],
    cell: 0.032,
    distance: (x, y, z) => {
      const oval = Math.hypot((x - 0.05) * 0.72, z);
      const slim = 0.165 - (y - deck) * 0.06;
      let part = Math.max(oval - slim, y - deck - 0.3, deck - 0.12 - y);
      part = Math.min(
        part,
        Math.max(Math.abs(oval - slim) - 0.022, Math.abs(y - deck - 0.31) - 0.03),
      );
      part = Math.min(part, ball(x, y, z, 0.05, deck + 0.3, 0, 0.13, 0.06, 0.1));
      // Rudders at the stern, and planes beside the tower.
      const sweep = (x + 0.98) * 0.5;
      part = Math.min(
        part,
        box(x, y - AXIS_Y, z, [-0.98, 0, 0], [0.15, 0.43 - sweep, 0.028], 0.02),
      );
      part = Math.min(
        part,
        box(x, y - AXIS_Y, z, [-0.98, 0, 0], [0.13, 0.028, 0.42 - sweep], 0.02),
      );
      part = Math.min(part, box(x, y, z, [0.66, AXIS_Y + 0.06, 0], [0.11, 0.025, 0.5], 0.02));
      // Skids hold it off the sand.
      part = Math.min(part, box(x, y, Math.abs(z), [0.02, 0, 0.2], [0.62, 0.04, 0.05], 0.03));
      for (const leg of [-0.38, 0.42]) {
        part = Math.min(part, box(x, y, Math.abs(z), [leg, 0.07, 0.2], [0.05, 0.1, 0.035], 0.02));
      }
      return part;
    },
    finish: (point, normal) => paint(point, normal.y, 0.96),
  });
  addPorthole(
    new THREE.Vector3(0.05, deck + 0.13, 0.158),
    new THREE.Vector3(0, 0.05, 1).normalize(),
    0.062,
  );

  const addPipe = (points: [number, number, number][], radius: number, light = 0.9) =>
    mesh.addTube(
      new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)))
        .getPoints(points.length * 4)
        .map((center) => ({ center, radius, finish: paint(center, 0.3, light) })),
      8,
    );
  // The periscope looks ahead.
  addPipe(
    [
      [0.0, deck + 0.28, 0],
      [0.0, deck + 0.52, 0],
      [0.02, deck + 0.64, 0],
      [0.12, deck + 0.68, 0],
      [0.19, deck + 0.68, 0],
    ],
    0.03,
  );
  addRing(mesh, {
    center: new THREE.Vector3(0.2, deck + 0.68, 0),
    outward: new THREE.Vector3(1, 0, 0),
    radius: 0.03,
    thick: 0.013,
    finishAt: brassAt,
  });
  // A rail on the deck behind the tower.
  for (const side of [-1, 1]) {
    const z = side * 0.13;
    addPipe(
      [
        [-0.2, deck - 0.02, z],
        [-0.22, deck + 0.14, z],
        [-0.45, deck + 0.14, z],
        [-0.68, deck + 0.09, z],
        [-0.7, deck - 0.12, z],
      ],
      0.013,
    );
    addPipe(
      [
        [-0.45, deck + 0.14, z],
        [-0.45, deck - 0.06, z],
      ],
      0.012,
    );
  }

  // The propeller, stopped at some odd angle.
  const hub = -HALF_LENGTH - 0.02;
  mesh.addTube(
    [0.03, 0.055, 0.05, 0.02].map((radius, index) => ({
      center: new THREE.Vector3(hub + 0.09 - index * 0.06, AXIS_Y, 0),
      radius,
      finish: brassAt(new THREE.Vector3(hub, AXIS_Y, index), 0.5),
    })),
    10,
  );
  const start = random.between(0, 1);
  for (let blade = 0; blade < 4; blade += 1) {
    const angle = start + (blade / 4) * Math.PI * 2;
    const outward = new THREE.Vector3(0, Math.cos(angle), Math.sin(angle));
    const aside = new THREE.Vector3(0, -Math.sin(angle), Math.cos(angle));
    for (const face of [1, -1]) {
      mesh.addGrid(7, 4, (row, column) => {
        const across = (column * 2 - 1) * face;
        const wide = 0.085 * Math.pow(Math.sin(Math.PI * (0.12 + row * 0.82)), 0.7);
        const point = new THREE.Vector3(hub, AXIS_Y, 0)
          .addScaledVector(outward, 0.03 + row * 0.27)
          .addScaledVector(aside, across * wide);
        point.x += across * wide * (0.75 - row * 0.35) + face * 0.004;
        return { point, finish: brassAt(point, 0.45) };
      });
    }
  }
}
