import * as THREE from 'three';
import { bumps, createRandom, type MeshBuilder } from './meshBuilder';
import { addColumn, stoneColor } from './stone';

const MOSS = new THREE.Color('#6f8f35');

type Slab = {
  center: THREE.Vector3;
  /** Half of its width, height and depth. */
  half: THREE.Vector3;
  turnY?: number;
  turnZ?: number;
  seed: number;
  /** Darker for stones that little light reaches. */
  light?: number;
  moss?: number;
};

/** A cut stone with straight faces and worn edges. It takes far fewer triangles than a round one. */
export function addSlab(mesh: MeshBuilder, color: THREE.Color, slab: Slab) {
  const { center, half, turnY = 0, turnZ = 0, seed, light = 1, moss = 1 } = slab;
  const random = createRandom(Math.floor(Math.abs(seed) * 977) + 3);
  const turn = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(
      0,
      turnY + random.between(-0.012, 0.012),
      turnZ + random.between(-0.008, 0.008),
    ),
  );
  const edge = Math.min(half.x, half.y, half.z) * 0.22;
  const tone = random.between(0.86, 1.12);
  const sizes = [half.x, half.y, half.z];

  const place = (local: THREE.Vector3) => local.applyQuaternion(turn).add(center);
  const add = (local: THREE.Vector3, up: number) => {
    const height = local.y / half.y;
    const point = place(local);
    const { x, y, z } = point;
    const shadeOf = light * tone * (0.62 + 0.3 * Math.max(0, up) + 0.1 * height);
    const result = stoneColor(color, point, shadeOf, 0.35);
    // Moss settles on top and hangs a little over the edge.
    const patch = bumps(x * 3.1 + 5, y * 2 + seed, z * 3.7);
    const settled = THREE.MathUtils.smoothstep(up, 0.2, 0.9) * moss;
    result.lerp(
      MOSS.clone().multiplyScalar(light * 0.85),
      settled * THREE.MathUtils.smoothstep(patch, 0.05, 0.5) * 0.85,
    );
    return mesh.addPoint(point, { color: result, grain: -0.4 });
  };

  const joinQuad = (corners: THREE.Vector3[], normal: THREE.Vector3, steps: number) => {
    // Corners: start, end along the first side, start and end of the opposite side.
    const across = corners[1].clone().sub(corners[0]);
    const down = corners[2].clone().sub(corners[0]);
    const flip = across.cross(down).dot(normal) < 0;
    let before: [number, number] | null = null;
    for (let step = 0; step <= steps; step += 1) {
      const share = step / steps;
      const top = add(corners[0].clone().lerp(corners[1], share), normal.y);
      const low = add(corners[2].clone().lerp(corners[3], share), normal.y);
      if (before) {
        const [a, c] = before;
        if (flip) {
          mesh.addTriangle(a, c, top);
          mesh.addTriangle(top, c, low);
        } else {
          mesh.addTriangle(a, top, c);
          mesh.addTriangle(top, low, c);
        }
      }
      before = [top, low];
    }
  };

  const at = (values: number[]) => new THREE.Vector3(values[0], values[1], values[2]);
  for (let axis = 0; axis < 3; axis += 1) {
    const u = (axis + 1) % 3;
    const v = (axis + 2) % 3;
    for (const side of [-1, 1]) {
      // The face itself. Its longer side is divided, so that stains can show.
      const [long, short] = sizes[u] >= sizes[v] ? [u, v] : [v, u];
      const corner = (l: number, s: number) => {
        const values = [0, 0, 0];
        values[axis] = side * sizes[axis];
        values[long] = l * (sizes[long] - edge);
        values[short] = s * (sizes[short] - edge);
        return at(values);
      };
      const normal = [0, 0, 0];
      normal[axis] = side;
      const steps = Math.max(
        1,
        Math.min(6, Math.round((sizes[long] / Math.max(0.08, sizes[short])) * mesh.detail)),
      );
      joinQuad([corner(-1, 1), corner(1, 1), corner(-1, -1), corner(1, -1)], at(normal), steps);

      // The worn edge between this face and the next one.
      for (const other of [-1, 1]) {
        const rim = (l: number, onFace: boolean) => {
          const values = [0, 0, 0];
          values[axis] = side * (sizes[axis] - (onFace ? 0 : edge));
          values[u] = other * (sizes[u] - (onFace ? edge : 0));
          values[v] = l * (sizes[v] - edge);
          return at(values);
        };
        const slope = [0, 0, 0];
        slope[axis] = side * 0.7;
        slope[u] = other * 0.7;
        joinQuad([rim(-1, true), rim(1, true), rim(-1, false), rim(1, false)], at(slope), 1);
      }
    }
  }
}

/** A row of stones of uneven length that together fill one long slab. */
function addCourse(
  mesh: MeshBuilder,
  color: THREE.Color,
  course: Slab & { stones: number; along?: 'x' | 'z' },
) {
  const { center, half, seed, stones, along = 'x' } = course;
  const random = createRandom(Math.floor(seed * 131) + 7);
  const cuts = Array.from({ length: stones + 1 }, (_, index) =>
    index === 0 || index === stones
      ? index / stones
      : (index + random.between(-0.22, 0.22)) / stones,
  );
  for (let index = 0; index < stones; index += 1) {
    const middle = (cuts[index] + cuts[index + 1]) / 2;
    const size = (cuts[index + 1] - cuts[index]) / 2;
    const stoneCenter = center.clone();
    const stoneHalf = half.clone();
    stoneCenter[along] += (middle * 2 - 1) * half[along];
    stoneHalf[along] = size * 2 * half[along] - 0.004;
    // Some stones have moved a little over the centuries.
    stoneCenter.z += random.between(-0.012, 0.012);
    addSlab(mesh, color, {
      ...course,
      center: stoneCenter,
      half: stoneHalf,
      seed: seed + index * 1.37,
    });
  }
}

const TIERS = 7;

/** A stepped pyramid with a shrine on top. A passage leads right through its foot. */
export function buildStepTemple(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const tall = 0.17;
  const doorTiers = 3;
  const doorHalf = 0.23;

  for (let tier = 0; tier < TIERS; tier += 1) {
    const width = 1.12 - tier * 0.115;
    const depth = 0.74 - tier * 0.07;
    const y = -0.06 + tier * tall;
    const parts =
      tier < doorTiers
        ? [-1, 1].map((side) => ({
            x: (side * (width + doorHalf)) / 2,
            half: (width - doorHalf) / 2,
          }))
        : [{ x: 0, half: width }];
    for (const { x, half } of parts) {
      // The wall, and a ledge that juts out over it.
      addCourse(mesh, color, {
        center: new THREE.Vector3(x, y + tall * 0.32, 0),
        half: new THREE.Vector3(half - 0.018, tall * 0.34, depth - 0.018),
        stones: Math.max(2, Math.round(half * 4.2)),
        seed: seed + tier * 3 + x,
        light: 0.86,
        moss: 0.3,
      });
      addCourse(mesh, color, {
        center: new THREE.Vector3(x, y + tall * 0.82, 0),
        half: new THREE.Vector3(half, tall * 0.18, depth),
        stones: Math.max(2, Math.round(half * 3)),
        seed: seed + tier * 5 + x + 0.4,
      });
    }
  }

  // The frame of the passage, leaning inward.
  for (const side of [-1, 1]) {
    addSlab(mesh, color, {
      center: new THREE.Vector3(side * (doorHalf + 0.03), 0.17, 0.76),
      half: new THREE.Vector3(0.065, 0.24, 0.07),
      turnZ: side * 0.06,
      seed: seed + side,
    });
  }
  addSlab(mesh, color, {
    center: new THREE.Vector3(0, 0.45, 0.73),
    half: new THREE.Vector3(0.39, 0.065, 0.1),
    seed: seed + 11,
  });

  // Two flights of stairs, one on each side of the passage.
  const steps = 15;
  const top = -0.06 + TIERS * tall;
  for (const side of [-1, 1]) {
    for (let step = 0; step < steps; step += 1) {
      const share = step / (steps - 1);
      const x = side * (0.62 - share * 0.36);
      const z = 0.86 - share * 0.5;
      const y = share * top;
      addSlab(mesh, color, {
        center: new THREE.Vector3(x, y - 0.02, z),
        half: new THREE.Vector3(0.12, 0.05, 0.075),
        seed: seed + step * 0.7 + side,
        moss: 0.5,
      });
    }
  }

  // The shrine: four pillars, a dark room and a heavy roof.
  const floor = top;
  addSlab(mesh, color, {
    center: new THREE.Vector3(0, floor + 0.16, -0.06),
    half: new THREE.Vector3(0.2, 0.17, 0.14),
    seed: seed + 21,
    light: 0.3,
    moss: 0,
  });
  for (const x of [-0.25, -0.1, 0.1, 0.25]) {
    for (const z of x === -0.25 || x === 0.25 ? [-0.17, 0.14] : [0.14]) {
      addSlab(mesh, color, {
        center: new THREE.Vector3(x, floor + 0.15, z),
        half: new THREE.Vector3(0.042, 0.17, 0.042),
        seed: seed + x * 9 + z,
        moss: 0,
      });
    }
  }
  const roof: [width: number, up: number, tall: number][] = [
    [0.345, 0.35, 0.045],
    [0.29, 0.43, 0.045],
    [0.2, 0.52, 0.055],
  ];
  for (const [width, up, thick] of roof) {
    addCourse(mesh, color, {
      center: new THREE.Vector3(0, floor + up, -0.02),
      half: new THREE.Vector3(width, thick, width * 0.72),
      stones: 3,
      seed: seed + up * 40,
    });
  }

  // Stones that came down.
  const random = createRandom(seed + 5);
  for (const [x, z] of [
    [-0.98, 0.84],
    [0.92, 0.9],
    [0.34, 1.02],
  ]) {
    addSlab(mesh, color, {
      center: new THREE.Vector3(x, 0.0, z),
      half: new THREE.Vector3(random.between(0.08, 0.13), 0.065, 0.075),
      turnY: random.between(-0.8, 0.8),
      turnZ: random.between(-0.25, 0.25),
      seed: seed + x * 7,
    });
  }
}

/** The front of a temple: steps, a row of columns and what is left of the gable. */
export function buildTemple(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  // Some stand mirrored, so that two temples in one view differ.
  const side = seed % 2 === 0 ? 1 : -1;
  const width = 1.25;
  const depth = 0.52;
  for (let step = 0; step < 4; step += 1) {
    addCourse(mesh, color, {
      center: new THREE.Vector3(0, -0.04 + step * 0.085, -0.02),
      half: new THREE.Vector3(width + 0.27 - step * 0.09, 0.044, depth + 0.3 - step * 0.09),
      stones: 5,
      seed: seed + step * 2.3,
      light: 0.95,
    });
  }

  const floor = 0.26;
  const columnHeight = 1.12;
  const lifted = new THREE.Vector3(0, floor, 0);
  const places = [-1.08, -0.65, -0.22, 0.22, 0.65, 1.08];
  places.forEach((place, index) => {
    const x = place * side;
    addColumn(mesh, color, {
      x,
      y: lifted.y,
      z: depth - 0.08,
      height: index === 4 ? 0.62 : columnHeight,
      broken: index === 4,
      seed: seed + index * 1.9,
      width: 0.72,
      shaftOnly: true,
    });
    const parts: [up: number, half: number, thick: number][] = [
      [0.035, 0.185, 0.035],
      [0.1, 0.165, 0.035],
    ];
    if (index !== 4)
      parts.push([columnHeight + 0.01, 0.15, 0.03], [columnHeight + 0.07, 0.195, 0.035]);
    for (const [up, half, thick] of parts) {
      addSlab(mesh, color, {
        center: new THREE.Vector3(x, floor + up, depth - 0.08),
        half: new THREE.Vector3(half, thick, half),
        seed: seed + index + up,
        moss: 0.4,
      });
    }
  });

  // The back wall and its doorway lie in shadow.
  for (const wall of [-1, 1]) {
    for (let row = 0; row < 6; row += 1) {
      addCourse(mesh, color, {
        center: new THREE.Vector3(wall * 0.74, floor + 0.09 + row * 0.215, -0.22),
        half: new THREE.Vector3(0.46, 0.106, 0.1),
        stones: 2 + (row % 2),
        seed: seed + row * 4 + wall,
        light: 0.5,
        moss: 0.2,
      });
    }
  }

  // The beam over the columns ends where a column is missing.
  const beam = floor + columnHeight + 0.18;
  for (const [center, half] of [
    [-0.44, 0.83],
    [1.09, 0.17],
  ]) {
    addCourse(mesh, color, {
      center: new THREE.Vector3(center * side, beam, 0.13),
      half: new THREE.Vector3(half, 0.075, 0.47),
      stones: half > 0.5 ? 4 : 1,
      seed: seed + center * 3,
    });
    addCourse(mesh, color, {
      center: new THREE.Vector3(center * side, beam + 0.13, 0.13),
      half: new THREE.Vector3(half + 0.05, 0.05, 0.52),
      stones: half > 0.5 ? 5 : 1,
      seed: seed + center * 5,
    });
  }

  // Half of the gable still stands, broken off in steps.
  const slope = 0.3;
  for (let row = 0; row < 5; row += 1) {
    const left = -1.2 + (row * 0.125 + 0.05) / slope;
    const right = 0.36 - row * 0.1;
    if (right - left < 0.14) break;
    addCourse(mesh, color, {
      center: new THREE.Vector3((side * (left + right)) / 2, beam + 0.24 + row * 0.12, 0.1),
      half: new THREE.Vector3((right - left) / 2, 0.06, 0.34),
      stones: Math.max(1, 4 - row),
      seed: seed + row * 6.1,
      light: 0.8,
    });
  }
  const from = new THREE.Vector3(-1.36 * side, beam + 0.2, 0.13);
  const to = new THREE.Vector3(0.08 * side, beam + 0.2 + 1.44 * slope, 0.13);
  const pieces = 5;
  for (let piece = 0; piece < pieces; piece += 1) {
    addSlab(mesh, color, {
      center: from.clone().lerp(to, (piece + 0.5) / pieces),
      half: new THREE.Vector3((from.distanceTo(to) / pieces) * 0.5, 0.045, 0.5),
      turnZ: side * Math.atan(slope),
      seed: seed + piece * 2.9,
    });
  }

  // The missing drums lie in front.
  addSlab(mesh, color, {
    center: new THREE.Vector3(0.98 * side, 0.02, 1.02),
    half: new THREE.Vector3(0.2, 0.1, 0.12),
    turnY: 0.5,
    turnZ: 0.12,
    seed: seed + 31,
  });
  addSlab(mesh, color, {
    center: new THREE.Vector3(0.55 * side, 0, 1.12),
    half: new THREE.Vector3(0.11, 0.07, 0.09),
    turnY: -0.4,
    turnZ: -0.2,
    seed: seed + 33,
  });
}
