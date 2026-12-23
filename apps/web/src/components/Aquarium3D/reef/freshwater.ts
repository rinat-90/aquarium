import * as THREE from 'three';
import { lighten, shade } from './corals';
import { bumps, createRandom, type MeshBuilder } from './meshBuilder';
import { addBlade } from './plants';

/** Broad dark leaves on short stems, like an anubias or a sword plant. */
export function buildBroadPlant(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);
  const leaves = 20;

  for (let leaf = 0; leaf < leaves; leaf++) {
    const angle = leaf * 2.399963;
    const outward = Math.sqrt((leaf + 0.4) / leaves);
    const lean = new THREE.Vector3(
      Math.cos(angle) * (0.25 + outward * 0.75),
      1.25 - outward * 0.7,
      Math.sin(angle) * (0.2 + outward * 0.5),
    ).normalize();
    const start = new THREE.Vector3(lean.x * 0.12, -0.08, lean.z * 0.1);
    const stem = random.between(0.2, 0.42);
    const phase = angle * 0.3;
    const end = start.clone().addScaledVector(lean, stem);

    mesh.addTube(
      [0, 0.5, 1].map((along) => ({
        center: start.clone().lerp(end, along),
        radius: 0.014,
        finish: { color: shade(color, 0.5), sway: along * along * 0.012, phase },
      })),
      4,
    );
    addBlade(
      mesh,
      lighten(shade(color, random.between(0.75, 1.15)), outward < 0.4 ? 0.12 : 0),
      {
        start: end,
        lean,
        length: random.between(0.36, 0.54),
        width: random.between(0.1, 0.145),
        phase,
        startSway: 0.012,
        sway: 0.03,
        ruffle: 0.012,
        facing: random.between(-0.5, 0.5),
      },
      7,
    );
  }
}

/** A thicket of stems with whorls of small leaves, brighter and redder at the top. */
export function buildStemPlant(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);
  const stems = 11;
  const tip = lighten(color, 0.18);

  for (let stem = 0; stem < stems; stem++) {
    const angle = stem * 2.399963;
    const outward = Math.sqrt((stem + 0.3) / stems);
    const base = new THREE.Vector3(
      Math.cos(angle) * outward * 0.42,
      -0.1,
      Math.sin(angle) * outward * 0.26,
    );
    const height = random.between(0.85, 1.6) * (1.1 - outward * 0.3);
    const phase = base.x * 2 + random.between(0, 0.6);
    const swayAt = (along: number) => along * along * height * 0.07;
    const pointAt = (along: number) =>
      new THREE.Vector3(base.x * (1 + along * 0.35), base.y + along * height, base.z);

    mesh.addTube(
      [0, 0.33, 0.66, 1].map((along) => ({
        center: pointAt(along),
        radius: 0.012,
        finish: { color: shade(color, 0.45 + along * 0.2), sway: swayAt(along), phase },
      })),
      3,
    );

    const whorls = Math.round(height * 8);
    for (let whorl = 0; whorl < whorls; whorl++) {
      const along = 0.12 + (whorl / whorls) * 0.88;
      const turn = random.between(0, 3);
      for (let leaf = 0; leaf < 3; leaf++) {
        const direction = turn + (leaf / 3) * Math.PI * 2;
        addBlade(
          mesh,
          shade(color, 0.7 + along * 0.4)
            .lerp(tip, along)
            .clone(),
          {
            start: pointAt(along),
            lean: new THREE.Vector3(
              Math.cos(direction),
              0.55 + along * 0.4,
              Math.sin(direction) * 0.8,
            ).normalize(),
            length: random.between(0.13, 0.18) * (1.15 - along * 0.35),
            width: 0.036,
            phase,
            startSway: swayAt(along),
            sway: 0.012,
            facing: 0,
          },
          3,
        );
      }
    }
  }
}

/** Low, dense green growth that covers the ground. */
export function buildMossCarpet(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);
  mesh.addGrid(
    9,
    30,
    (row, column) => {
      const angle = column * Math.PI * 2;
      const lumps = bumps(Math.cos(angle) * row * 6 + seed, row * 5, Math.sin(angle) * row * 6);
      const edge = 1 + bumps(Math.cos(angle) * 2, seed, Math.sin(angle) * 2) * 0.16;
      return {
        point: new THREE.Vector3(
          Math.cos(angle) * row * 0.95 * edge,
          -0.1 + Math.sqrt(1 - row * row * 0.98) * 0.21 + lumps * 0.03,
          Math.sin(angle) * row * 0.4 * edge,
        ),
        finish: { color: shade(color, 0.55 + lumps * 0.25), grain: 1 },
      };
    },
    'down',
  );

  const tufts = 150;
  for (let tuft = 0; tuft < tufts; tuft++) {
    const angle = tuft * 2.399963;
    const outward = Math.sqrt((tuft + 0.5) / tufts);
    addBlade(
      mesh,
      shade(color, random.between(0.8, 1.3)),
      {
        start: new THREE.Vector3(
          Math.cos(angle) * outward * 0.92,
          -0.11 + Math.sqrt(1 - outward * outward * 0.98) * 0.2,
          Math.sin(angle) * outward * 0.39,
        ),
        lean: new THREE.Vector3(
          random.between(-0.7, 0.7),
          1,
          random.between(-0.2, 0.8),
        ).normalize(),
        length: random.between(0.06, 0.12),
        width: 0.022,
        phase: angle,
        sway: 0.008,
        facing: random.between(-0.6, 0.6),
      },
      2,
    );
  }
}

/** A gnarled root that arches over the ground, mossy on top. */
export function buildDriftwood(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);
  const moss = new THREE.Color('#5f8a35');

  const grow = (
    start: THREE.Vector3,
    heading: THREE.Vector3,
    radius: number,
    length: number,
    generation: number,
  ) => {
    const steps = 6;
    const position = start.clone();
    const direction = heading.clone();
    const rings = [];
    for (let step = 0; step <= steps; step++) {
      const along = step / steps;
      const knot = 1 + bumps(position.x * 5, position.y * 5, position.z * 5 + seed) * 0.22;
      const green = THREE.MathUtils.smoothstep(
        bumps(position.x * 3 + seed, position.y * 3, 1),
        0,
        0.5,
      );
      rings.push({
        center: position.clone(),
        radius: radius * (1 - along * 0.55) * knot,
        finish: {
          color: shade(color, 0.55 + Math.min(0.5, position.y * 0.45)).lerp(moss, green * 0.6),
          grain: -0.8,
        },
      });
      if (step === steps) break;
      // Branches reach up first and then bend over.
      direction.y -= 0.17;
      direction.x += random.between(-0.22, 0.22);
      direction.z += random.between(-0.18, 0.18);
      direction.normalize();
      position.addScaledVector(direction, length / steps);

      if (generation > 0 && (step === 1 || step === 3)) {
        grow(
          position,
          direction
            .clone()
            .add(new THREE.Vector3(random.between(-0.9, 0.9), 0.65, random.between(-0.5, 0.5)))
            .normalize(),
          radius * 0.52,
          length * 0.66,
          generation - 1,
        );
      }
    }
    mesh.addTube(rings, generation > 0 ? 9 : 6);
  };

  grow(
    new THREE.Vector3(-0.7, -0.1, 0),
    new THREE.Vector3(0.62, 0.8, 0).normalize(),
    0.17,
    1.75,
    2,
  );
  grow(
    new THREE.Vector3(-0.5, -0.1, 0.1),
    new THREE.Vector3(-0.5, 0.8, 0.2).normalize(),
    0.11,
    0.9,
    1,
  );
}
