import * as THREE from 'three';
import { bumps, createRandom, type Finish, type MeshBuilder, type Random } from './meshBuilder';

const UP = new THREE.Vector3(0, 1, 0);
const WHITE = new THREE.Color('#fff4e6');

/** Darker near the floor and between branches, where less light arrives. */
export const shade = (color: THREE.Color, amount: number) => color.clone().multiplyScalar(amount);
export const lighten = (color: THREE.Color, amount: number) => color.clone().lerp(WHITE, amount);

/** Turn a direction by a random amount without letting it point down. */
function bend(direction: THREE.Vector3, amount: number, random: Random, flat = 1) {
  const turned = direction
    .clone()
    .add(
      new THREE.Vector3(
        random.between(-amount, amount),
        random.between(-amount * 0.4, amount * 0.5),
        random.between(-amount, amount) * flat,
      ),
    );
  if (turned.y < 0.12) turned.y = 0.12;
  return turned.normalize();
}

/** Staghorn coral: stiff antlers that fork again and again, with pale growing tips. */
export function buildStaghornCoral(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);

  const grow = (
    start: THREE.Vector3,
    direction: THREE.Vector3,
    radius: number,
    length: number,
    generation: number,
  ) => {
    const isTip = generation === 0;
    const steps = 3;
    const rings = [];
    const position = start.clone();
    let heading = direction.clone();

    for (let step = 0; step <= steps; step++) {
      const along = step / steps;
      const paleness = isTip ? along * along * 0.75 : 0;
      rings.push({
        center: position.clone(),
        radius: radius * (1 - along * (isTip ? 0.5 : 0.24)),
        finish: {
          color: lighten(shade(color, 0.42 + Math.min(0.6, position.y * 0.52)), paleness),
          grain: 1,
        },
      });
      if (step === steps) break;
      heading = bend(heading, 0.14, random).lerp(UP, 0.08).normalize();
      position.addScaledVector(heading, length / steps);
    }
    mesh.addTube(rings, generation > 1 ? 7 : 5);

    if (isTip) return;
    const forks = random() < 0.35 ? 3 : 2;
    const turn = random.between(0, Math.PI * 2);
    for (let fork = 0; fork < forks; fork++) {
      const angle = turn + (fork / forks) * Math.PI * 2;
      const side = new THREE.Vector3(Math.cos(angle), 0.25, Math.sin(angle) * 0.75);
      grow(
        position.clone().addScaledVector(heading, -radius * 0.6),
        heading.clone().addScaledVector(side, 0.72).normalize(),
        radius * 0.72,
        length * random.between(0.68, 0.94),
        generation - 1,
      );
    }
  };

  const trunks = 5;
  for (let trunk = 0; trunk < trunks; trunk++) {
    const angle = (trunk / trunks) * Math.PI * 2 + random.between(-0.3, 0.3);
    const lean = new THREE.Vector3(Math.cos(angle) * 0.75, 1, Math.sin(angle) * 0.55).normalize();
    grow(
      new THREE.Vector3(Math.cos(angle) * 0.1, -0.12, Math.sin(angle) * 0.08),
      lean,
      0.088,
      random.between(0.34, 0.46),
      3,
    );
  }
}

/** Brain coral: a dome covered by winding ridges and dark grooves. */
export function buildBrainCoral(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const groove = shade(color, 0.3);
  const ridge = lighten(color, 0.22);

  mesh.addGrid(
    40,
    84,
    (row, column) => {
      const angle = column * Math.PI * 2;
      const fall = row * Math.PI * 0.62;
      const direction = new THREE.Vector3(
        Math.sin(fall) * Math.cos(angle),
        Math.cos(fall),
        Math.sin(fall) * Math.sin(angle),
      );
      // Stripes of a strongly bent field wind around like a maze.
      const { x, y, z } = direction;
      const field =
        x * 5 +
        z * 4 +
        bumps(x * 2.6 + seed, y * 2.6, z * 2.6) * 4.2 +
        bumps(x * 4.5, y * 4.5 + seed, z * 4.5) * 1.6;
      const winding = Math.pow(0.5 + 0.5 * Math.sin(field * 3.1), 0.7);
      const radius = 0.56 * (1 + bumps(x * 1.4, y * 1.4, z * 1.4 + seed) * 0.06 + winding * 0.05);
      const light = 0.45 + 0.55 * Math.max(0, 1 - row * 0.9);
      return {
        point: direction.multiplyScalar(radius).multiply(new THREE.Vector3(1.12, 0.86, 1)),
        finish: { color: groove.clone().lerp(ridge, winding).multiplyScalar(light), grain: 0.45 },
      };
    },
    'down',
  );
}

/** Tube sponges: open chimneys of different heights with thick lips. */
export function buildTubeSponge(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);
  const tubes = 7;

  for (let tube = 0; tube < tubes; tube++) {
    const angle = tube * 2.4 + random.between(-0.2, 0.2);
    const distance = tube === 0 ? 0 : 0.17 + 0.045 * tube;
    const base = new THREE.Vector3(
      Math.cos(angle) * distance,
      -0.1,
      Math.sin(angle) * distance * 0.7,
    );
    const height = (tube === 0 ? 1.35 : random.between(0.5, 1.1)) * 1.02;
    const radius = random.between(0.105, 0.145);
    const lean = new THREE.Vector3(base.x * 0.55, 1, base.z * 0.5).normalize();
    const phase = random.between(0, 6);

    // Up the outside, over the lip and down into the dark middle.
    const profile: [height: number, width: number, light: number][] = [
      [0, 0.72, 0.36],
      [0.2, 0.86, 0.55],
      [0.45, 0.94, 0.76],
      [0.7, 1.04, 0.92],
      [0.9, 1.16, 1.05],
      [0.98, 1.24, 1.25],
      [1.01, 1.12, 1.4],
      [0.97, 0.88, 0.75],
      [0.8, 0.72, 0.22],
      [0.55, 0.6, 0.07],
    ];
    mesh.addGrid(
      profile.length - 1,
      14,
      (row, column) => {
        const [up, width, light] = profile[Math.round(row * (profile.length - 1))];
        const around = column * Math.PI * 2;
        const ribs = 1 + 0.045 * Math.sin(around * 7 + up * 3) + 0.05 * Math.sin(up * 13 + tube);
        const curve = Math.sin(up * 2.4) * 0.05;
        return {
          point: base
            .clone()
            .addScaledVector(lean, up * height)
            .add(
              new THREE.Vector3(
                Math.cos(around) * radius * width * ribs + curve,
                0,
                Math.sin(around) * radius * width * ribs,
              ),
            ),
          finish: { color: shade(color, light), sway: up * up * 0.018, phase, grain: 0.8 },
        };
      },
      'up',
    );
  }
}

/** Sea fan: a flat net of fine branches that bows in the current as one sheet. */
export function buildSeaFan(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);

  const grow = (
    start: THREE.Vector3,
    angle: number,
    radius: number,
    length: number,
    generation: number,
  ) => {
    const steps = 2;
    const rings = [];
    const position = start.clone();
    let heading = angle;

    for (let step = 0; step <= steps; step++) {
      const height = Math.max(0, position.y);
      rings.push({
        center: position.clone(),
        radius: radius * (1 - (step / steps) * 0.25),
        finish: {
          color: lighten(
            shade(color, 0.5 + Math.min(0.55, height * 0.42)),
            generation === 0 ? 0.25 : 0,
          ),
          sway: height * height * 0.055,
          // One phase bends the whole fan together, slightly later at the edges.
          phase: position.x * 0.5,
          grain: 0.5,
        } satisfies Finish,
      });
      if (step === steps) break;
      heading += random.between(-0.12, 0.12);
      position.x += Math.sin(heading) * (length / steps);
      position.y += Math.cos(heading) * (length / steps);
      position.z += random.between(-0.012, 0.012) - position.x * position.x * 0.012;
    }
    mesh.addTube(rings, generation > 3 ? 5 : 3);

    if (generation === 0) return;
    const spread = generation > 4 ? 0.52 : 0.36;
    for (const side of [-1, 1]) {
      // Keep the outer branches from curling back to the floor.
      const next = THREE.MathUtils.clamp(
        heading + side * spread * random.between(0.7, 1.15),
        -1.45,
        1.45,
      );
      grow(position, next, radius * 0.74, length * random.between(0.78, 0.96), generation - 1);
    }
  };

  grow(
    new THREE.Vector3(0, -0.1, 0),
    random.between(-0.08, 0.08),
    0.055,
    0.3,
    mesh.detail < 1 ? 6 : 7,
  );
}

/** Anemone: a short foot under a thick crown of soft tentacles. */
export function buildAnemone(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);
  const foot = shade(color, 0.42).lerp(new THREE.Color('#7a5a4c'), 0.35);

  mesh.addGrid(
    7,
    14,
    (row, column) => {
      const angle = column * Math.PI * 2;
      const width = 0.2 + Math.pow(row, 1.6) * 0.2;
      return {
        point: new THREE.Vector3(
          Math.cos(angle) * width * (row > 0.95 ? 0.15 : 1),
          -0.1 + row * 0.4,
          Math.sin(angle) * width * 0.9 * (row > 0.95 ? 0.15 : 1),
        ),
        finish: { color: shade(foot, 0.5 + row * 0.7), grain: 0.35 },
      };
    },
    'up',
  );

  const tentacles = mesh.detail < 1 ? 84 : 120;
  const thickness = mesh.detail < 1 ? 0.036 : 0.031;
  for (let index = 0; index < tentacles; index++) {
    // Sunflower spacing covers the crown evenly, from the middle outward.
    const outward = Math.sqrt((index + 0.5) / tentacles);
    const angle = index * 2.399963;
    const start = new THREE.Vector3(
      Math.cos(angle) * outward * 0.36,
      0.3 - outward * outward * 0.12,
      Math.sin(angle) * outward * 0.32,
    );
    const direction = new THREE.Vector3(
      Math.cos(angle) * outward * 1.25,
      1.05 - outward * 0.75,
      Math.sin(angle) * outward * 1.1,
    ).normalize();
    const length = random.between(0.42, 0.66);
    const phase = angle * 0.35 + random.between(0, 1.6);
    const curl = random.between(-0.25, 0.25);

    const steps = 5;
    const rings = [];
    for (let step = 0; step <= steps; step++) {
      const along = step / steps;
      const center = start.clone().addScaledVector(direction, length * along);
      center.x += Math.sin(along * 2.2) * curl * 0.35;
      // Tips lift again after the tentacle droops outward.
      center.y += (along * along * 0.22 - along * 0.1) * outward;
      rings.push({
        center,
        radius: thickness * (1 - along * 0.42) * (step === steps ? 1.3 : 1),
        finish: {
          color: lighten(
            shade(color, 0.4 + along * 0.62),
            step === steps ? 0.7 : along * along * 0.2,
          ),
          sway: along * along * 0.115,
          phase,
          glow: along * 0.05,
        },
      });
    }
    mesh.addTube(rings, 4);
  }
}

/** Plate coral: overlapping ruffled leaves around a short stem. */
export function buildPlateCoral(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);
  const leaves = 11;

  for (let leaf = 0; leaf < leaves; leaf++) {
    const turn = leaf * 2.4 + random.between(-0.25, 0.25);
    const layer = leaf / (leaves - 1);
    const reach = 0.8 - layer * 0.38 + random.between(-0.05, 0.06);
    const rise = 0.1 + layer * 0.52;
    const arc = random.between(1.5, 2.1);
    const waves = random.between(4, 6);

    mesh.addGrid(7, 22, (row, column) => {
      const around = turn + (column - 0.5) * arc;
      const outward = row * reach * (1 - Math.pow(Math.abs(column - 0.5) * 2, 4) * 0.3);
      const ruffle =
        Math.sin(column * Math.PI * waves + leaf) * 0.075 * row * row +
        Math.sin(column * 21 + leaf * 2) * 0.016 * row;
      return {
        point: new THREE.Vector3(
          Math.cos(around) * (outward + 0.03),
          rise * (0.15 + 0.85 * Math.pow(row, 0.75)) + row * row * 0.07 + ruffle,
          Math.sin(around) * (outward + 0.03) * 0.85,
        ),
        finish: {
          color: lighten(
            shade(color, 0.34 + row * 0.5 + layer * 0.16),
            row > 0.94 ? 0.42 : row * row * 0.1,
          ),
          grain: 0.65,
        },
      };
    });
  }
}

/** Finger coral: plump soft fingers that nod with the swell. */
export function buildFingerCoral(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);
  const fingers = 24;

  for (let finger = 0; finger < fingers; finger++) {
    const outward = Math.sqrt((finger + 0.4) / fingers);
    const angle = finger * 2.399963;
    const start = new THREE.Vector3(
      Math.cos(angle) * outward * 0.44,
      -0.1,
      Math.sin(angle) * outward * 0.34,
    );
    const height = (1.02 - outward * 0.46) * random.between(0.8, 1.15);
    const radius = random.between(0.052, 0.074);
    const phase = random.between(0, 2.4);
    const lean = new THREE.Vector3(start.x * 0.75, 1, start.z * 0.6).normalize();

    const steps = 6;
    const rings = [];
    for (let step = 0; step <= steps; step++) {
      const along = step / steps;
      const center = start.clone().addScaledVector(lean, height * along);
      center.x += Math.sin(along * 3 + phase) * 0.035;
      rings.push({
        center,
        // Slightly thicker toward a rounded end.
        radius: radius * (0.85 + 0.3 * along) * (step === steps ? 0.72 : 1),
        finish: {
          color: lighten(shade(color, 0.32 + along * 0.72), along > 0.8 ? 0.16 : 0),
          sway: along * along * 0.05,
          phase,
          grain: 0.9,
        },
      });
    }
    mesh.addTube(rings, 7);
  }
}

/** Mushroom leather coral: ruffled caps on thick stalks, with shining edges. */
export function buildMushroomCoral(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);
  const stalk = color.clone().lerp(new THREE.Color('#8f7f9c'), 0.6);

  [
    { x: -0.34, z: 0.05, height: 0.52, width: 0.3 },
    { x: 0.03, z: -0.08, height: 0.88, width: 0.42 },
    { x: 0.4, z: 0.08, height: 0.6, width: 0.31 },
  ].forEach(({ x, z, height, width }, index) => {
    const phase = random.between(0, 4);
    // Stalk, underside of the cap, ruffled edge, then the top to its middle.
    const profile: [up: number, out: number, light: number, glow: number][] = [
      [-0.1, 0.36, 0.4, 0],
      [0.25, 0.24, 0.6, 0],
      [0.68, 0.23, 0.7, 0.02],
      [0.84, 0.42, 0.55, 0.05],
      [0.93, 0.8, 0.65, 0.12],
      [0.98, 1, 1.15, 0.42],
      [1.06, 0.92, 1, 0.2],
      [1.13, 0.6, 0.85, 0.1],
      [1.12, 0.3, 0.75, 0.08],
      [1.07, 0.02, 0.6, 0.08],
    ];
    mesh.addGrid(
      profile.length - 1,
      26,
      (row, column) => {
        const [up, out, light, glow] = profile[Math.round(row * (profile.length - 1))];
        const angle = column * Math.PI * 2;
        const ruffle = up > 0.8 ? Math.pow(out, 3) : 0;
        const wave = Math.sin(angle * 6 + index) + 0.4 * Math.sin(angle * 11 + index * 2);
        const reach = out * width * (1 + ruffle * 0.08 * wave);
        return {
          point: new THREE.Vector3(
            x + Math.cos(angle) * reach,
            up * height + ruffle * 0.06 * wave,
            z + Math.sin(angle) * reach * 0.85,
          ),
          finish: {
            color: shade(up > 0.8 ? color : stalk, light),
            sway: Math.max(0, up) ** 2 * 0.03,
            phase,
            glow,
            grain: 0.7,
          },
        };
      },
      'up',
    );
  });
}

/** Starfish: five tapering arms resting on the sand, tipped toward the viewer. */
export function buildStarfish(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);
  const turn = random.between(0, 1);
  const tilt = new THREE.Matrix4().makeRotationX(0.62);

  mesh.addGrid(
    9,
    60,
    (row, column) => {
      const angle = column * Math.PI * 2;
      const arm = Math.pow(0.5 + 0.5 * Math.cos((angle - turn) * 5), 1.5);
      const reach = 0.09 + 0.31 * arm;
      const thickness = 0.085 * Math.sqrt(Math.max(0, 1 - row * row)) * (1 - row * 0.35);
      const spine = Math.abs(Math.sin(row * 22)) * arm * (1 - row);
      return {
        point: new THREE.Vector3(
          Math.cos(angle) * reach * row,
          thickness + 0.02,
          Math.sin(angle) * reach * row,
        )
          .applyMatrix4(tilt)
          .add(new THREE.Vector3(0, 0.1, 0.05)),
        finish: { color: lighten(shade(color, 0.95 - row * 0.3), spine * 0.45), grain: 0.8 },
      };
    },
    'down',
  );
}
