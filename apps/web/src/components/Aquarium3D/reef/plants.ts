import * as THREE from 'three';
import { shade } from './corals';
import { createRandom, type MeshBuilder, type Random } from './meshBuilder';

export type Blade = {
  start: THREE.Vector3;
  lean: THREE.Vector3;
  length: number;
  width: number;
  phase: number;
  /** How far the tip moves. */
  sway: number;
  /** Movement the blade takes over from the stem it grows on. */
  startSway?: number;
  ruffle?: number;
  /** Turns a blade around its own length. 0 shows its flat side to the viewer. */
  facing: number;
};

/** A thin leaf with a raised middle, so light slides over it as it bends. */
export function addBlade(mesh: MeshBuilder, color: THREE.Color, blade: Blade, rows = 7) {
  const { start, lean, length, width, phase, sway, startSway = 0, ruffle = 0, facing } = blade;
  const side = new THREE.Vector3(lean.y, -lean.x, 0).normalize().applyAxisAngle(lean, facing);
  const front = side.clone().cross(lean).normalize();

  mesh.addGrid(rows, 2, (row, column) => {
    const across = column * 2 - 1;
    const taper = Math.pow(Math.sin(Math.PI * (0.08 + row * 0.92)), 0.6);
    const wave = Math.sin(row * 11 + phase * 3 + column * 2.5) * ruffle * Math.abs(across);
    return {
      point: start
        .clone()
        .addScaledVector(lean, length * row)
        .addScaledVector(new THREE.Vector3(0, -1, 0), length * row * row * 0.16)
        .addScaledVector(side, across * width * taper)
        .addScaledVector(front, (1 - Math.abs(across)) * width * 0.35 + wave),
      finish: {
        color: shade(color, (0.42 + row * 0.62) * (across === 0 ? 0.8 : 1)),
        sway: startSway + row * row * sway,
        phase,
        glow: 0.03,
      },
    };
  });
}

/** Giant kelp: tall stems that swing slowly, each with streaming leaves. */
export function buildKelp(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);
  const stems = 5;

  for (let index = 0; index < stems; index++) {
    const x = (index - (stems - 1) / 2) * 0.21 + random.between(-0.05, 0.05);
    const z = random.between(-0.22, 0.22);
    const height = random.between(1.7, 2.7);
    const phase = index * 0.45 + random.between(0, 0.4);
    const lean = random.between(-0.08, 0.08);
    // The stem bends more toward its free end. Leaves use the same curve.
    const swayAt = (along: number) => along * along * height * 0.115;
    const pointAt = (along: number) =>
      new THREE.Vector3(
        x + lean * along * height + Math.sin(along * 4 + phase) * 0.05,
        -0.1 + along * height,
        z,
      );

    const steps = 9;
    mesh.addTube(
      Array.from({ length: steps + 1 }, (_, step) => {
        const along = step / steps;
        return {
          center: pointAt(along),
          radius: 0.02 * (1 - along * 0.55),
          finish: { color: shade(color, 0.4 + along * 0.35), sway: swayAt(along), phase },
        };
      }),
      5,
    );

    const leaves = Math.round(height * 8);
    for (let leaf = 0; leaf < leaves; leaf++) {
      const along = 0.1 + (leaf / leaves) * 0.9;
      const direction = leaf % 2 ? 1 : -1;
      addBlade(
        mesh,
        shade(color, random.between(0.85, 1.15)),
        {
          start: pointAt(along),
          lean: new THREE.Vector3(
            direction * random.between(0.7, 1),
            random.between(0.45, 0.9),
            random.between(-0.5, 0.5),
          ).normalize(),
          length: random.between(0.3, 0.46) * (1 - along * 0.25),
          width: random.between(0.045, 0.066),
          phase: phase + random.between(-0.2, 0.2),
          startSway: swayAt(along),
          sway: 0.06,
          ruffle: 0.014,
          facing: random.between(-0.9, 0.9),
        },
        5,
      );
    }
  }
}

/**
 * A kelp forest: stems that rise from one foot on the rock to the surface, held
 * up by a small float under every leaf, with the tops trailing in the current.
 */
export function buildForestKelp(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);
  const stems = 4;

  // The foot: a tangle of short roots that grips the ground.
  for (let root = 0; root < 16; root++) {
    const angle = root * 2.399963;
    const reach = random.between(0.12, 0.26);
    const at = (along: number) =>
      new THREE.Vector3(
        Math.cos(angle) * reach * along,
        0.17 * (1 - along * along) - 0.07 * along,
        Math.sin(angle) * reach * along * 0.8,
      );
    mesh.addTube(
      [0, 0.5, 1].map((along) => ({
        center: at(along),
        radius: 0.022 * (1 - along * 0.5),
        finish: { color: shade(color, 0.42 + along * 0.12), grain: -0.4 },
      })),
      5,
    );
  }

  for (let stem = 0; stem < stems; stem++) {
    const x = random.between(-0.07, 0.07);
    const z = random.between(-0.06, 0.06);
    const height = random.between(7.4, 10.2);
    const phase = stem * 0.5 + random.between(0, 0.4);
    const spreadX = (stem - (stems - 1) / 2) * 0.24 + random.between(-0.1, 0.1);
    const spreadZ = random.between(-0.3, 0.3);
    const bow = random.between(0, 6);
    const swayAt = (along: number) => along ** 1.6 * height * 0.062;
    const pointAt = (along: number) => {
      // Stems part quickly above the foot. The top bends over along the surface.
      const apart = 1 - (1 - Math.min(1, along * 3)) ** 2;
      const top = Math.max(0, along - 0.8) / 0.2;
      return new THREE.Vector3(
        x + spreadX * apart + Math.sin(along * 7 + bow) * 0.13 * along + top * top * 0.9,
        0.1 + along * height - top * top * height * 0.05,
        z + spreadZ * apart + Math.cos(along * 6 + bow) * 0.1 * along,
      );
    };

    const steps = 22;
    mesh.addTube(
      Array.from({ length: steps + 1 }, (_, step) => {
        const along = step / steps;
        return {
          center: pointAt(along),
          radius: 0.02 * (1 - along * 0.5),
          finish: { color: shade(color, 0.5 + along * 0.4), sway: swayAt(along), phase },
        };
      }),
      5,
    );

    const leaves = Math.round(height * 7);
    for (let leaf = 0; leaf < leaves; leaf++) {
      const along = 0.05 + ((leaf + random.between(0, 0.6)) / leaves) * 0.95;
      const angle = leaf * 2.6 + random.between(-0.5, 0.5);
      const start = pointAt(along);
      const lean = new THREE.Vector3(
        Math.cos(angle) + 0.25,
        random.between(0.15, 0.75),
        Math.sin(angle) * 0.7,
      ).normalize();
      const tint = shade(color, random.between(0.8, 1.25));
      const sway = swayAt(along);

      // The float, filled with gas, where the leaf begins.
      const float = (out: number) => start.clone().addScaledVector(lean, out);
      mesh.addTube(
        [
          [0, 0.008],
          [0.06, 0.026],
          [0.12, 0.009],
        ].map(([out, radius]) => ({
          center: float(out),
          radius,
          finish: { color: shade(tint, 1.15), sway, phase, glow: 0.04 },
        })),
        4,
      );
      addBlade(
        mesh,
        tint,
        {
          start: float(0.11),
          lean,
          length: random.between(0.42, 0.72) * (1 - along * 0.2),
          width: random.between(0.05, 0.078),
          phase: phase + random.between(-0.25, 0.25),
          startSway: sway,
          sway: 0.09,
          ruffle: 0.02,
          facing: random.between(-1.1, 1.1),
        },
        5,
      );
    }
  }
}

function addGrass(
  mesh: MeshBuilder,
  color: THREE.Color,
  random: Random,
  options: { blades: number; spread: number; height: [number, number]; width: [number, number] },
) {
  for (let index = 0; index < options.blades; index++) {
    const angle = index * 2.399963;
    const outward = Math.sqrt((index + 0.5) / options.blades);
    const start = new THREE.Vector3(
      Math.cos(angle) * outward * options.spread,
      -0.1,
      Math.sin(angle) * outward * options.spread * 0.4,
    );
    const length = random.between(...options.height) * (1.1 - outward * 0.35);
    addBlade(mesh, shade(color, random.between(0.72, 1.18)), {
      start,
      lean: new THREE.Vector3(start.x * 0.55 + random.between(-0.18, 0.18), 1, start.z).normalize(),
      length,
      width: random.between(...options.width),
      // Neighbors move nearly together, so gusts roll across the patch.
      phase: start.x * 2.2 + random.between(0, 0.7),
      sway: length * 0.17,
      ruffle: options.width[1] > 0.06 ? 0.02 : 0,
      facing: random.between(-0.7, 0.7),
    });
  }
}

/** A meadow of narrow blades. */
export function buildSeagrass(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  addGrass(mesh, color, createRandom(seed), {
    blades: 70,
    spread: 0.85,
    height: [0.45, 0.95],
    width: [0.016, 0.026],
  });
}

/** A bunch of broad, wavy leaves. */
export function buildSeaweed(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  addGrass(mesh, color, createRandom(seed), {
    blades: 20,
    spread: 0.32,
    height: [0.9, 1.6],
    width: [0.05, 0.085],
  });
}

/** Sea pens: feathers that shine in the dark. */
export function buildSeaPen(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);
  const pens = 5;

  for (let pen = 0; pen < pens; pen++) {
    const x = (pen - 2) * 0.2 + random.between(-0.04, 0.04);
    const z = random.between(-0.18, 0.18);
    const height = random.between(0.75, 1.35);
    const phase = random.between(0, 3);
    const lean = x * 0.3;
    const swayAt = (along: number) => along * along * height * 0.1;
    const pointAt = (along: number) =>
      new THREE.Vector3(x + lean * along, -0.1 + along * height, z + Math.sin(along * 3) * 0.05);

    mesh.addTube(
      Array.from({ length: 8 }, (_, step) => {
        const along = step / 7;
        return {
          center: pointAt(along),
          radius: 0.028 * (1 - along * 0.6),
          finish: {
            color: shade(color, 0.3 + along * 0.4),
            sway: swayAt(along),
            phase,
            glow: along * 0.35,
          },
        };
      }),
      5,
    );

    const plumes = 13;
    for (let plume = 0; plume < plumes; plume++) {
      const along = 0.28 + (plume / plumes) * 0.7;
      const start = pointAt(along);
      const reach = 0.24 * Math.sin(Math.PI * (0.18 + (plume / plumes) * 0.78));
      for (const side of [-1, 1]) {
        const steps = 3;
        mesh.addTube(
          Array.from({ length: steps + 1 }, (_, step) => {
            const out = step / steps;
            return {
              center: start
                .clone()
                .add(new THREE.Vector3(side * reach * out, reach * out * (0.35 + out * 0.5), 0)),
              radius: 0.011 * (step === steps ? 1.7 : 1),
              finish: {
                color: shade(color, 0.6 + out * 0.5),
                sway: swayAt(along) + out * out * 0.02,
                phase: phase + out * 0.4,
                glow: 0.2 + out * out * 0.75,
              },
            };
          }),
          3,
        );
      }
    }
  }
}
