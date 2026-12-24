import * as THREE from 'three';
import { lighten, shade } from './corals';
import { bumps, createRandom, type MeshBuilder, type Random } from './meshBuilder';

const EMBER = new THREE.Color('#ff9a3c');
const BODY = new THREE.Color('#2b2f63');

type Bulb = {
  /** From the foot to the tip. */
  path: THREE.Vector3[];
  /** Radius for every part of the way, from 0 to 1. */
  radiusAt: (along: number) => number;
  ribs: number;
  rows: number;
  dot: number;
  phase: number;
  sway: number;
};

/** A ribbed body with a line of small lights on every rib. */
function addBulb(mesh: MeshBuilder, light: THREE.Color, random: Random, bulb: Bulb) {
  const curve = new THREE.CatmullRomCurve3(bulb.path);
  const { radiusAt, ribs, phase, sway } = bulb;
  // Slow devices get fewer lights, but larger ones.
  const share = Math.sqrt(Math.min(1, mesh.detail));
  const rows = Math.round(bulb.rows * share);
  const dot = bulb.dot / Math.sqrt(share);
  const frameAt = (along: number) => {
    const center = curve.getPoint(along);
    const tangent = curve.getTangent(along);
    const across = new THREE.Vector3(0, 0, 1).cross(tangent).normalize();
    const outward = tangent.clone().cross(across).normalize();
    return { center, tangent, across, outward };
  };
  const onBody = (along: number, angle: number, rib: number) => {
    const { center, across, outward } = frameAt(along);
    const spoke = across
      .clone()
      .multiplyScalar(Math.cos(angle))
      .addScaledVector(outward, Math.sin(angle));
    const radius = radiusAt(along) * (0.9 + 0.1 * rib);
    return { point: center.addScaledVector(spoke, radius), spoke };
  };

  // Lights near the tip turn from cool to warm.
  const lightAt = (along: number) =>
    light.clone().lerp(EMBER, THREE.MathUtils.smoothstep(along, 0.62, 0.95));

  mesh.addGrid(
    16,
    ribs * 4,
    (row, column) => {
      const angle = column * Math.PI * 2;
      const rib = Math.pow(Math.abs(Math.cos((angle * ribs) / 2)), 0.7);
      const { point } = onBody(row, angle, rib);
      const color = BODY.clone()
        .lerp(lightAt(row), 0.16 + 0.24 * rib)
        .multiplyScalar(0.55 + 0.35 * row + 0.15 * bumps(point.x * 9, point.y * 9, point.z * 9));
      return {
        point,
        finish: { color, glow: 0.42 + 0.3 * rib, grain: 0.5, sway: sway * row * row, phase },
      };
    },
    'down',
  );

  for (let rib = 0; rib < ribs; rib += 1) {
    const angle = (rib / ribs) * Math.PI * 2;
    // Nobody sees the lights at the back.
    if (Math.sin(angle) < -0.45) continue;
    for (let row = 0; row < rows; row += 1) {
      const along = 0.1 + ((row + (rib % 2) * 0.5) / rows) * 0.84;
      const { point, spoke } = onBody(along, angle, 1);
      const size = dot * random.between(0.75, 1.2) * (1 - along * 0.25);
      const { tangent } = frameAt(along);
      const aside = tangent.clone().cross(spoke).normalize();
      const color = lighten(lightAt(along), 0.06);
      const finish = { color, glow: 1, sway: sway * along * along, phase };
      const top = mesh.addPoint(point.clone().addScaledVector(spoke, size * 0.7), {
        ...finish,
        color: lighten(color, 0.25),
      });
      const rim = Array.from({ length: 6 }, (_, corner) => {
        const turn = (corner / 6) * Math.PI * 2;
        return mesh.addPoint(
          point
            .clone()
            .addScaledVector(aside, Math.cos(turn) * size)
            .addScaledVector(tangent, Math.sin(turn) * size)
            .addScaledVector(spoke, -0.004),
          finish,
        );
      });
      rim.forEach((from, corner) => mesh.addTriangle(top, from, rim[(corner + 1) % 6]));
    }
  }

  // A tuft of fine feelers at the tip.
  const { center, tangent, across, outward } = frameAt(1);
  const feelers = 16;
  const tuft = radiusAt(0.85);
  for (let feeler = 0; feeler < feelers; feeler += 1) {
    const angle = feeler * 2.399963;
    const spread = Math.sqrt((feeler + 0.5) / feelers);
    const lean = across
      .clone()
      .multiplyScalar(Math.cos(angle) * spread)
      .addScaledVector(outward, Math.sin(angle) * spread)
      .addScaledVector(tangent, 0.9)
      .normalize();
    const length = tuft * random.between(0.45, 0.75);
    const start = center
      .clone()
      .addScaledVector(across, Math.cos(angle) * spread * tuft * 0.5)
      .addScaledVector(outward, Math.sin(angle) * spread * tuft * 0.5)
      .addScaledVector(tangent, -tuft * 0.12);
    mesh.addTube(
      [0, 0.5, 1].map((share) => ({
        center: start.clone().addScaledVector(lean, share * length),
        radius: tuft * 0.055 * (1 - share * 0.6),
        finish: {
          color: lighten(shade(EMBER, 0.7 + share * 0.4), share * 0.25),
          glow: 0.55 + share * 0.45,
          sway: sway + share * share * 0.03,
          phase,
        },
      })),
      4,
    );
  }
}

/** Round, ribbed corals that shine in the dark. */
export function buildStarlightCoral(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);
  const bulbs: [x: number, z: number, size: number][] = [
    [-0.02, -0.12, 0.42],
    [0.56, 0.06, 0.27],
    [-0.5, 0.12, 0.24],
    [0.2, 0.36, 0.17],
  ];
  bulbs.forEach(([x, z, size], index) => {
    const tall = size * random.between(1.55, 1.9);
    addBulb(mesh, color.clone().offsetHSL(random.between(-0.04, 0.04), 0, 0), random, {
      path: [
        new THREE.Vector3(x, -0.08, z),
        new THREE.Vector3(x, tall * 0.5, z),
        new THREE.Vector3(x + random.between(-0.03, 0.03), tall, z),
      ],
      radiusAt: (along) =>
        size * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(along * 1.75 - 0.75), 2.6)), 0.5),
      ribs: index === 0 ? 16 : 12,
      rows: index === 0 ? 8 : 6,
      dot: index === 0 ? 0.021 : 0.017,
      phase: index,
      sway: 0,
    });
  });
}

/** Tall fingers with rows of lights that lean in the current. */
export function buildStarlightFingers(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);
  const fingers = 6;
  for (let finger = 0; finger < fingers; finger += 1) {
    const side = (finger / (fingers - 1)) * 2 - 1;
    const height = (1.5 - Math.abs(side) * 0.6) * random.between(0.85, 1.12);
    const out = side * random.between(0.42, 0.62);
    const z = (finger % 2 ? 0.12 : -0.1) + random.between(-0.04, 0.04);
    const width = random.between(0.085, 0.115);
    addBulb(mesh, color.clone().offsetHSL(random.between(-0.05, 0.05), 0, 0), random, {
      path: [
        new THREE.Vector3(side * 0.12, -0.1, z * 0.5),
        new THREE.Vector3(side * 0.24 + out * 0.3, height * 0.32, z),
        new THREE.Vector3(side * 0.2 + out * 0.78, height * 0.68, z),
        new THREE.Vector3(side * 0.18 + out * 0.86, height, z),
      ],
      radiusAt: (along) =>
        width * (0.72 + 0.36 * along) * Math.sqrt(Math.max(0, 1 - Math.pow(along, 9))),
      ribs: 9,
      rows: 15,
      dot: 0.0125,
      phase: finger * 0.6,
      sway: 0.07,
    });
  }
}
