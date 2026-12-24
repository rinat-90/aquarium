import * as THREE from 'three';
import { lighten, shade } from './corals';
import { bumps, createRandom, type Finish, type MeshBuilder } from './meshBuilder';
import { CRAB_PART } from './reefMaterial';

const BELLY = new THREE.Color('#d9b68c');
const DARK = new THREE.Color('#241713');

/** A purple urchin: a dark ball under a coat of long and short spines. */
export function buildSeaUrchin(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);
  const center = new THREE.Vector3(0, 0.15, 0);
  const radius = 0.2;

  mesh.addGrid(
    12,
    20,
    (row, column) => {
      const fall = row * Math.PI;
      const angle = column * Math.PI * 2;
      const direction = new THREE.Vector3(
        Math.sin(fall) * Math.cos(angle),
        Math.cos(fall) * 0.78,
        Math.sin(fall) * Math.sin(angle),
      );
      return {
        point: direction.clone().multiplyScalar(radius).add(center),
        finish: { color: shade(color, 0.3 + 0.18 * direction.y), grain: 1 },
      };
    },
    'down',
  );

  const spines = 260;
  for (let index = 0; index < spines; index++) {
    // Even steps around a ball, without the part that rests on the ground.
    const height = 1 - (index / spines) * 1.5;
    const around = index * 2.399963;
    const flat = Math.sqrt(1 - height * height);
    const direction = new THREE.Vector3(
      Math.cos(around) * flat + random.between(-0.12, 0.12),
      height + random.between(-0.1, 0.1),
      Math.sin(around) * flat + random.between(-0.12, 0.12),
    ).normalize();
    const length = random() < 0.3 ? random.between(0.08, 0.13) : random.between(0.17, 0.26);
    const phase = random.between(0, 6);
    const light = 0.55 + 0.45 * Math.max(0, direction.y);
    const ring = (along: number, width: number) => ({
      center: center.clone().addScaledVector(direction, radius * 0.86 + length * along),
      radius: width,
      finish: {
        color: lighten(shade(color, light * (0.75 + along * 0.5)), along * 0.22),
        // Spines feel around slowly, each for itself.
        sway: along * 0.012,
        phase,
      },
    });
    mesh.addTube([ring(0, 0.011), ring(0.55, 0.008), ring(1, 0.002)], 4);
  }
}

/** Mottled shell: dark on the back, pale freckles, a lighter belly. */
function shellColor(color: THREE.Color, point: THREE.Vector3, light: number, seed: number) {
  const { x, y, z } = point;
  const blotch = bumps(x * 14 + seed, y * 14, z * 14);
  const freckle = bumps(x * 47, y * 47 + seed, z * 47);
  return color
    .clone()
    .lerp(DARK, THREE.MathUtils.smoothstep(blotch, 0.05, 0.6) * 0.45)
    .lerp(BELLY, THREE.MathUtils.smoothstep(freckle, 0.4, 0.75) * 0.4)
    .multiplyScalar(light);
}

/**
 * A shore crab that faces the glass. It is one mesh: `motion` says which leg or
 * claw a point belongs to, and the vertex shader moves them. See CRAB_PART.
 */
export function buildCrab(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);
  const middle = new THREE.Vector3(0, 0.17, 0);

  // The shell: widest in front of the middle, with teeth along the front edge.
  mesh.addGrid(
    18,
    56,
    (row, column) => {
      const fall = row * Math.PI;
      const angle = column * Math.PI * 2;
      const [across, forward] = [Math.cos(angle), Math.sin(angle)];
      const rim = Math.sin(fall) ** 0.72;
      const isFront = THREE.MathUtils.smoothstep(forward, -0.1, 0.35);
      const isEdge = Math.sin(fall) ** 14;
      const teeth = Math.abs(Math.sin(angle * 11)) * 0.055 * isFront * isEdge;
      const width = 0.255 * (1 + forward * 0.16 - forward * forward * 0.1) * (1 + teeth);
      const length = (forward > 0 ? 0.165 : 0.19) * (1 + teeth);
      const up = Math.cos(fall);
      const lumps = bumps(across * rim * 4.2 + seed, up * 2, forward * rim * 4.2);
      const point = new THREE.Vector3(
        across * rim * width,
        up * (up > 0 ? 0.095 + lumps * 0.012 : 0.06),
        forward * rim * length,
      ).add(middle);
      const back = THREE.MathUtils.smoothstep(up, -0.35, 0.05);
      const light = 0.62 + 0.38 * Math.max(0, up) + lumps * 0.12;
      return {
        point,
        finish: {
          color: BELLY.clone()
            .multiplyScalar(0.62)
            .lerp(shellColor(color, point, light, seed), back),
          grain: -0.55 * back,
        },
      };
    },
    'down',
  );

  const limb = (
    points: [x: number, y: number, z: number, radius: number][],
    part: number,
    options: { sides: number; tip: THREE.Color; joints?: number[] },
  ) => {
    const curve = new THREE.CatmullRomCurve3(
      points.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
      false,
      'catmullrom',
      0.35,
    );
    const steps = (points.length - 1) * 3;
    mesh.addTube(
      Array.from({ length: steps + 1 }, (_, step) => {
        const along = step / steps;
        const place = along * (points.length - 1);
        const index = Math.min(points.length - 2, Math.floor(place));
        const radius = THREE.MathUtils.lerp(points[index][3], points[index + 1][3], place - index);
        const isJoint = options.joints?.some((joint) => Math.abs(joint - place) < 0.2);
        const center = curve.getPoint(along);
        const finish: Finish = {
          color: shellColor(color, center, isJoint ? 1.25 : 0.82, seed).lerp(
            options.tip,
            THREE.MathUtils.smoothstep(along, 0.8, 1) * 0.75,
          ),
          sway: along,
          phase: part,
          grain: -0.3,
        };
        return { center, radius: radius * (isJoint ? 0.86 : 1), finish };
      }),
      options.sides,
    );
  };

  for (const side of [-1, 1]) {
    // Four walking legs: up to the knee, then down to a sharp foot.
    for (let leg = 0; leg < 4; leg++) {
      const turn = 0.42 - leg * 0.36 + random.between(-0.05, 0.05);
      const reach = (leg === 3 ? 0.84 : 1) * random.between(0.96, 1.05);
      const at = (out: number, y: number, radius: number): [number, number, number, number] => [
        side * (0.17 + out * reach * Math.cos(turn)),
        y,
        0.06 - leg * 0.055 + out * reach * Math.sin(turn),
        radius,
      ];
      // Neighbors, and legs across from each other, take turns.
      const step = ((leg + (side > 0 ? 1 : 0)) % 2) * Math.PI + leg * 0.35;
      limb(
        [
          at(0, 0.15, 0.027),
          at(0.17, 0.25, 0.031),
          at(0.25, 0.225, 0.024),
          at(0.35, 0.085, 0.018),
          at(0.4, -0.05, 0.004),
        ],
        CRAB_PART.leg + step,
        { sides: 6, tip: DARK, joints: [1, 2, 3] },
      );
    }

    // Claws, folded in front of the shell. One is a little larger, as on most crabs.
    const size = side > 0 ? 1.12 : 0.94;
    const part = side > 0 ? CRAB_PART.rightClaw : CRAB_PART.leftClaw;
    limb(
      [
        [side * 0.18, 0.15, 0.1, 0.034],
        [side * 0.31, 0.17, 0.17, 0.042],
        [side * 0.32, 0.16, 0.26, 0.034],
      ],
      part,
      { sides: 8, tip: color, joints: [1] },
    );
    const wrist = new THREE.Vector3(side * 0.315, 0.16, 0.265);
    const toward = new THREE.Vector3(side * -0.72, -0.1, 0.55).normalize();
    const lift = new THREE.Vector3(0, 1, 0).addScaledVector(toward, 0.1).normalize();
    const addClawPart = (
      profile: [along: number, up: number, radius: number][],
      tip: THREE.Color,
      sides: number,
    ) =>
      mesh.addTube(
        profile.map(([along, up, radius], index) => {
          const center = wrist
            .clone()
            .addScaledVector(toward, along * size)
            .addScaledVector(lift, up * size);
          return {
            center,
            radius: radius * size,
            finish: {
              color: shellColor(color, center, 1.02, seed + 3).lerp(
                tip,
                (index / (profile.length - 1)) ** 2 * 0.8,
              ),
              sway: 1,
              phase: part,
              grain: -0.45,
            },
          };
        }),
        sides,
      );
    // The palm, the fixed finger below and the thumb that closes on it.
    addClawPart(
      [
        [-0.02, 0, 0.022],
        [0.025, 0.004, 0.052],
        [0.075, 0.006, 0.064],
        [0.12, 0, 0.052],
        [0.15, -0.012, 0.034],
      ],
      color,
      10,
    );
    addClawPart(
      [
        [0.12, -0.022, 0.034],
        [0.17, -0.034, 0.026],
        [0.215, -0.026, 0.016],
        [0.245, -0.006, 0.004],
      ],
      DARK,
      7,
    );
    addClawPart(
      [
        [0.11, 0.034, 0.028],
        [0.155, 0.056, 0.024],
        [0.205, 0.046, 0.016],
        [0.24, 0.016, 0.004],
      ],
      DARK,
      7,
    );

    // Eyes on short stalks.
    const eye = (along: number) =>
      new THREE.Vector3(side * (0.062 + along * 0.012), 0.195 + along * 0.058, 0.15 + along * 0.02);
    mesh.addTube(
      [
        { center: eye(0), radius: 0.012, finish: { color: shade(color, 0.8) } },
        { center: eye(0.7), radius: 0.011, finish: { color: shade(color, 0.7) } },
        { center: eye(0.8), radius: 0.019, finish: { color: DARK } },
        { center: eye(1.1), radius: 0.02, finish: { color: shade(DARK, 0.5) } },
        { center: eye(1.3), radius: 0.011, finish: { color: shade(DARK, 0.5) } },
      ],
      8,
    );
  }
}
