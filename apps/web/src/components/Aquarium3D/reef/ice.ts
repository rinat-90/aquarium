import * as THREE from 'three';
import { bumps, createRandom, type MeshBuilder } from './meshBuilder';
import { addBoulder } from './stone';

const STONE = new THREE.Color('#77818a');

/** Boulders in freezing water. Fine white frost has settled on top. */
export function buildFrostyRocks(mesh: MeshBuilder, picked: THREE.Color, seed: number) {
  const color = picked.clone().lerp(STONE, 0.4);
  const random = createRandom(seed);
  const stones: [x: number, y: number, z: number, size: number][] = [
    [0.02, 0.24, -0.1, 0.5],
    [-0.5, 0.1, 0.02, 0.34],
    [0.52, 0.08, 0.06, 0.32],
    [-0.16, 0, 0.32, 0.18],
    [0.27, 0.01, 0.34, 0.15],
  ];
  for (const [x, y, z, size] of stones) {
    addBoulder(mesh, color, {
      center: new THREE.Vector3(x, y, z),
      size: new THREE.Vector3(
        size * random.between(0.95, 1.2),
        size * random.between(0.72, 1),
        size * random.between(0.8, 1),
      ),
      seed: random.between(0, 50),
      growth: 0.25,
      frost: 1,
    });
  }
}

/**
 * Anchor ice: in very cold seas, thin plates of ice grow on the stones of the
 * seabed and stand out in every direction.
 */
export function buildAnchorIce(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);
  const core = new THREE.Vector3(0, 0.02, 0);
  addBoulder(mesh, STONE, {
    center: core,
    size: new THREE.Vector3(0.3, 0.17, 0.22),
    seed: random.between(0, 50),
    growth: 0,
    frost: 1,
  });

  const deep = color.clone().multiply(new THREE.Color('#5f9fbd'));
  const plates = 110;
  for (let plate = 0; plate < plates; plate++) {
    const around = plate * 2.399963;
    const height = 1 - (plate / plates) * 1.02;
    const flat = Math.sqrt(Math.max(0, 1 - height * height));
    const out = new THREE.Vector3(
      Math.cos(around) * flat * 1.25 + random.between(-0.3, 0.3),
      height + random.between(0, 0.35),
      Math.sin(around) * flat + random.between(-0.3, 0.3),
    ).normalize();
    const side = new THREE.Vector3(
      random.between(-1, 1),
      random.between(-1, 1),
      random.between(-1, 1),
    )
      .cross(out)
      .normalize();
    const front = side.clone().cross(out);
    const start = core.clone().add(out.clone().multiply(new THREE.Vector3(0.24, 0.12, 0.17)));
    const length = random.between(0.14, 0.46) * (0.75 + 0.35 * height);
    const width = length * random.between(0.1, 0.25);
    const shift = random.between(-0.3, 0.3);
    const wear = random.between(0, 9);

    mesh.addGrid(4, 4, (row, column) => {
      const across = column * 2 - 1;
      // A long plate with worn corners, not a pointed crystal.
      const outline = (0.8 + row * 0.35) * (1 - Math.max(0, row - 0.7) * 1.7);
      const chip = 1 + bumps(row * 5 + wear, across * 2, wear) * 0.16;
      const edge = Math.max(Math.abs(across), row);
      return {
        point: start
          .clone()
          .addScaledVector(out, length * row * (1 - Math.abs(across - shift) * 0.3) * chip)
          .addScaledVector(side, across * width * outline * chip)
          .addScaledVector(front, bumps(row * 2 + wear, across, 0) * 0.012),
        finish: {
          // Clear and blue inside, white along the edges where light gathers.
          color: deep
            .clone()
            .lerp(color, 0.25 + 0.75 * edge ** 2.2)
            .multiplyScalar(0.7 + row * 0.35),
          glow: 0.05 + 0.13 * edge * row,
        },
      };
    });
  }
}
