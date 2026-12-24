import * as THREE from 'three';
import {
  buildAnemone,
  buildBrainCoral,
  buildFingerCoral,
  buildPlateCoral,
  buildStaghornCoral,
  buildTubeSponge,
  lighten,
  shade,
} from './corals';
import { CHEST_HINGE } from './reefMaterial';
import { bumps, createRandom, MeshBuilder, type Finish, type Random } from './meshBuilder';

const MOSS = new THREE.Color('#5f8436');
const GOLD = new THREE.Color('#c99a3f');
const PAINT = new THREE.Color('#2f6f8c');
const HALF_LENGTH = 1.55;
/** Corals on the hull are small on the screen and need few triangles. */
const HULL_CORAL_DETAIL = 0.35;

/** Wet old wood: darker low down, with moss growing where light falls. */
function wood(color: THREE.Color, point: THREE.Vector3, light: number, moss = 1): THREE.Color {
  const { x, y, z } = point;
  const streak = Math.sin(y * 46 + bumps(x * 2, y * 5, z * 3) * 4);
  const patch = bumps(x * 2.6 + 4, y * 3.1, z * 2.8);
  return color
    .clone()
    .multiplyScalar(light * (1 + streak * 0.1))
    .lerp(
      MOSS.clone().multiplyScalar(light),
      THREE.MathUtils.smoothstep(patch, 0.1, 0.5) * 0.7 * moss,
    );
}

/** The top edge of an undamaged hull. `along` runs from the stern (-1) to the bow (1). */
function railHeight(along: number) {
  const curve = 0.6 + 0.3 * along * along + 0.12 * Math.max(0, along) ** 3;
  return curve + THREE.MathUtils.smoothstep(-along, 0.42, 0.5) * 0.24;
}

function hullPoint(along: number, up: number, side: number): THREE.Vector3 {
  const bow = Math.max(0, along);
  const keel = 0.55 * bow ** 5;
  const beam =
    along > 0
      ? 0.44 * Math.pow(1 - Math.pow(along, 2.6), 0.7)
      : 0.44 - 0.12 * Math.pow(-along, 2.5);
  return new THREE.Vector3(
    along * HALF_LENGTH + up * 0.34 * bow ** 3 - up * 0.12 * Math.max(0, -along) ** 3,
    keel + (railHeight(along) - keel) * Math.pow(up, 1.25),
    side * beam * Math.pow(up, 0.55) * (1 - 0.14 * up * up),
  );
}

/** How much of the hull still stands: the middle is broken open. */
function wholeUpTo(along: number, seed: number) {
  const wound = Math.exp(-(((along - 0.12) / 0.3) ** 2));
  return 1.02 - wound * 0.52 - Math.max(0, bumps(along * 9 + seed, seed, 2)) * 0.22 * (wound + 0.3);
}

function addSpar(
  mesh: MeshBuilder,
  color: THREE.Color,
  from: THREE.Vector3,
  to: THREE.Vector3,
  radius: number,
  sides = 6,
) {
  const steps = 4;
  mesh.addTube(
    Array.from({ length: steps + 1 }, (_, step) => {
      const center = from.clone().lerp(to, step / steps);
      return {
        center,
        radius: radius * (1 - (step / steps) * 0.35),
        finish: { color: wood(color, center, 0.85, 0.6), grain: -0.35 } satisfies Finish,
      };
    }),
    sides,
  );
}

/** A slack rope. It sags in the middle and moves a little with the water. */
function addRope(mesh: MeshBuilder, from: THREE.Vector3, to: THREE.Vector3, sag: number) {
  const color = new THREE.Color('#8f7a55');
  const steps = 5;
  mesh.addTube(
    Array.from({ length: steps + 1 }, (_, step) => {
      const along = step / steps;
      const center = from.clone().lerp(to, along);
      const slack = Math.sin(along * Math.PI);
      center.y -= slack * sag;
      return {
        center,
        radius: 0.0075,
        finish: { color: shade(color, 0.8), sway: slack * 0.02, phase: from.x * 2 },
      };
    }),
    3,
  );
}

/** Torn canvas under a yard: ragged at the bottom, with holes, billowing slowly. */
function addSail(
  mesh: MeshBuilder,
  random: Random,
  yard: { center: THREE.Vector3; half: number; drop: number },
) {
  const canvas = new THREE.Color('#cbbd98');
  const seed = random.between(0, 40);
  const { center, half, drop } = yard;

  mesh.addGrid(
    9,
    26,
    (row, column) => {
      const across = column * 2 - 1;
      const torn = 0.62 + 0.38 * bumps(across * 5 + seed, seed, 1) - 0.18 * Math.abs(across);
      const down = row * drop * Math.max(0.2, torn);
      const belly = Math.sin(row * Math.PI * 0.8) * (1 - across * across * 0.6);
      return {
        point: new THREE.Vector3(
          // Uneven edges, so that tears do not look cut with scissors.
          center.x + across * half * (1 - row * 0.08) + bumps(across * 31, row * 47, seed) * 0.022,
          center.y - down,
          center.z + 0.03 + belly * 0.13 + Math.sin(across * 9 + seed) * 0.012 * row,
        ),
        finish: {
          color: canvas
            .clone()
            .lerp(MOSS, Math.max(0, bumps(across * 3, row * 3 + seed, 2)) * 0.5)
            .multiplyScalar(0.62 + belly * 0.34 - row * 0.1),
          sway: row * row * 0.07,
          phase: seed + across * 0.6,
        },
      };
    },
    'sheet',
    (row, column) => row < 0.15 || bumps(column * 8 + seed, row * 4, seed) < 0.56,
  );
}

/** A mast with yards, torn sails, a lookout and ropes down to the rails. */
function addMast(
  mesh: MeshBuilder,
  color: THREE.Color,
  random: Random,
  mast: { along: number; height: number; lean: number; yards: number[]; lookout: boolean },
) {
  const foot = new THREE.Vector3(mast.along * HALF_LENGTH, 0.12, 0);
  const top = foot.clone().add(new THREE.Vector3(mast.lean * mast.height, mast.height, 0));
  const at = (share: number) => foot.clone().lerp(top, share);
  addSpar(mesh, color, foot, top, 0.05, 8);

  for (const share of mast.yards) {
    const center = at(share);
    const half = 0.62 * (1.3 - share * 0.6) * mast.height * 0.52;
    const tilt = random.between(-0.09, 0.09);
    addSpar(
      mesh,
      color,
      center.clone().add(new THREE.Vector3(-half, -tilt, 0.05)),
      center.clone().add(new THREE.Vector3(half, tilt, 0.05)),
      0.025,
    );
    addSail(mesh, random, { center, half: half * 0.88, drop: mast.height * 0.29 });
  }

  if (mast.lookout) {
    const center = at(0.72);
    mesh.addGrid(
      3,
      12,
      (row, column) => {
        const angle = column * Math.PI * 2;
        const radius = 0.06 + row * 0.07;
        const point = new THREE.Vector3(
          center.x + Math.cos(angle) * radius,
          center.y + row * 0.13,
          center.z + Math.sin(angle) * radius,
        );
        return { point, finish: { color: wood(color, point, 0.5 + row * 0.4), grain: -0.4 } };
      },
      'up',
    );
  }

  for (const side of [-1, 1]) {
    for (const reach of [-0.3, 0.24]) {
      const along = THREE.MathUtils.clamp(mast.along + reach, -0.95, 0.92);
      addRope(mesh, at(0.95), hullPoint(along, 0.95, side), random.between(0.02, 0.07));
    }
  }
}

/** A wooden sailing ship, broken open in the middle, with masts and torn sails. */
export function buildShipwreck(
  mesh: MeshBuilder,
  color: THREE.Color,
  seed: number,
  detail: number,
) {
  const random = createRandom(seed);
  // Built upright first, then laid on its side a little and sunk into the sand.
  const ship = new MeshBuilder(detail);

  const planks = 9;
  for (const side of [-1, 1]) {
    for (let plank = 0; plank < planks; plank++) {
      const tone = random.between(0.78, 1.12);
      const missing = random.between(-0.9, 0.9);
      const gap = random() < 0.4 ? 0.07 : 0;
      ship.addGrid(
        1,
        34,
        (row, column) => {
          const along = column * 2 - 1;
          const up = Math.max(0, plank - 0.12 + row * 1.2) / planks;
          const point = hullPoint(along, Math.min(1.02, up), side);
          // Every plank overlaps the one below, which draws a line of shadow.
          point.z += side * (1 - row) * 0.022;
          const light = (0.5 + up * 0.5) * tone * (row === 0 ? 1.12 : 0.66);
          // Old blue paint is left on the upper planks of the stern.
          const isPainted = along < -0.44 && plank >= planks - 4;
          const worn = THREE.MathUtils.smoothstep(bumps(along * 13, up * 9, side + 5), -0.45, 0.25);
          const base = isPainted ? color.clone().lerp(PAINT, 0.35 + 0.5 * worn) : color;
          return { point, finish: { color: wood(base, point, light), grain: -0.55 } };
        },
        'sheet',
        (_, column) => {
          const along = column * 2 - 1;
          return (
            (plank + 0.5) / planks < wholeUpTo(along, side * 3 + seed) &&
            Math.abs(along - missing) > gap
          );
        },
      );
    }

    // The ribs stay standing where the planks are gone.
    for (let rib = 0; rib < 6; rib++) {
      const along = -0.28 + rib * 0.16;
      const reach = random.between(0.72, 1.02);
      ship.addTube(
        Array.from({ length: 6 }, (_, step) => {
          const center = hullPoint(along, 0.12 + (step / 5) * (reach - 0.12), side * 0.93);
          return {
            center,
            radius: 0.026 - step * 0.0022,
            finish: { color: wood(color, center, 0.42 + step * 0.09), grain: -0.4 },
          };
        }),
        5,
      );
    }

    // The rail on posts, fore and aft of the break.
    for (const [from, to] of [
      [-0.97, -0.5],
      [0.55, 0.93],
    ]) {
      const posts = 6;
      const rail = Array.from({ length: posts }, (_, post) => {
        const base = hullPoint(from + ((to - from) * post) / (posts - 1), 0.98, side);
        const head = base.clone().add(new THREE.Vector3(0, 0.12, 0));
        addSpar(ship, color, base, head, 0.014, 4);
        return head;
      });
      ship.addTube(
        rail.map((center) => ({
          center,
          radius: 0.019,
          finish: { color: wood(color, center, 1.05), grain: -0.4 },
        })),
        5,
      );
    }
  }

  /** Gilded wood, dull and green in places. */
  const gilded = (point: THREE.Vector3, light: number): Finish => ({
    color: GOLD.clone()
      .lerp(MOSS, Math.max(0, bumps(point.x * 7, point.y * 7, point.z * 7 + seed)) * 0.7)
      .multiplyScalar(light),
    grain: -0.3,
  });
  const addTrim = (points: THREE.Vector3[], radius: number, sides = 5) =>
    ship.addTube(
      points.map((center) => ({ center, radius, finish: gilded(center, 0.9) })),
      sides,
    );
  const along = (from: number, to: number, up: number, side: number, steps = 7) =>
    Array.from({ length: steps }, (_, step) => {
      const point = hullPoint(from + ((to - from) * step) / (steps - 1), up, side);
      point.z += side * 0.035;
      return point;
    });
  for (const side of [-1, 1]) {
    // Carved bands above and below the windows, and one that runs up to the bow.
    addTrim(along(-0.99, -0.43, 0.62, side), 0.017);
    addTrim(along(-0.99, -0.43, 0.88, side), 0.02);
    addTrim(along(0.52, 0.97, 0.86, side), 0.016);
    // Pillars between the windows.
    for (let pillar = 0; pillar < 5; pillar++) {
      const place = -0.917 + pillar * 0.115;
      addTrim(
        [0.62, 0.88].map((up) => {
          const point = hullPoint(place, up, side);
          point.z += side * 0.035;
          return point;
        }),
        0.013,
      );
    }
  }
  // The frame of the flat stern, and a scroll at the end of the bow.
  for (const up of [0.62, 0.99]) {
    const [left, right] = [hullPoint(-1, up, -1), hullPoint(-1, up, 1)];
    addTrim([left, left.clone().lerp(right, 0.5), right], 0.024);
  }
  addTrim(
    Array.from({ length: 12 }, (_, step) => {
      const turn = (step / 11) * Math.PI * 2.6;
      const reach = 0.15 * (1 - step / 14);
      return hullPoint(1, 0.8, 0).add(
        new THREE.Vector3(0.1 + Math.sin(turn) * reach, 0.02 - Math.cos(turn) * reach, 0),
      );
    }),
    0.024,
  );

  // Two lanterns on the stern still glow.
  for (const side of [-1, 1]) {
    const foot = hullPoint(-0.97, 1, side * 0.8);
    const top = foot.clone().add(new THREE.Vector3(-0.05, 0.24, 0));
    addTrim([foot, top], 0.013);
    const ring = (up: number, radius: number, isGlass: boolean) => {
      const center = top.clone().add(new THREE.Vector3(0, up, 0));
      return {
        center,
        radius,
        finish: isGlass
          ? { color: new THREE.Color('#ffc766'), glow: 0.9 }
          : { ...gilded(center, 0.8), glow: 0 },
      };
    };
    ship.addTube(
      [
        ring(0, 0.035, false),
        ring(0.012, 0.045, false),
        ring(0.013, 0.036, true),
        ring(0.095, 0.048, true),
        ring(0.096, 0.06, false),
        ring(0.15, 0.012, false),
      ],
      8,
    );
  }

  // Decks: the raised one at the stern and a short one at the bow.
  for (const [from, to, up] of [
    [-0.98, -0.46, 0.84],
    [0.5, 0.94, 0.8],
  ]) {
    ship.addGrid(9, 4, (row, column) => {
      const along = from + (to - from) * row;
      const edge = hullPoint(along, up, 1);
      const point = new THREE.Vector3(edge.x, edge.y, edge.z * (column * 2 - 1));
      return { point, finish: { color: wood(color, point, 0.72, 1.4), grain: -0.5 } };
    });
  }

  // The flat stern.
  ship.addGrid(8, 8, (row, column) => {
    const point = hullPoint(-1, 0.05 + row * 0.95, 1);
    point.z *= column * 2 - 1;
    return { point, finish: { color: wood(color, point, 0.4 + row * 0.5), grain: -0.6 } };
  });

  // Cabin windows with a faint warm light behind them.
  const lamp = new THREE.Color('#e9a94f');
  for (const side of [-1, 1]) {
    for (let window = 0; window < 4; window++) {
      const along = -0.9 + window * 0.115;
      ship.addGrid(1, 1, (row, column) => {
        const point = hullPoint(along + column * 0.062, 0.68 + row * 0.13, side);
        point.z += side * 0.034;
        return { point, finish: { color: shade(lamp, 0.55 + row * 0.3), glow: 0.5 } };
      });
    }
  }

  addSpar(
    ship,
    color,
    hullPoint(0.86, 0.94, 0),
    new THREE.Vector3(HALF_LENGTH + 0.95, 1.62, 0),
    0.045,
    7,
  );
  addMast(ship, color, random, {
    along: -0.12,
    height: 2.25,
    lean: -0.05,
    yards: [0.6, 0.88],
    lookout: true,
  });
  addMast(ship, color, random, {
    along: 0.56,
    height: 1.75,
    lean: 0.1,
    yards: [0.74],
    lookout: false,
  });
  addRope(
    ship,
    new THREE.Vector3(-0.29, 2.3, 0),
    new THREE.Vector3(HALF_LENGTH + 0.85, 1.55, 0),
    0.14,
  );

  // Coral has settled on the wood.
  const growths: [typeof buildAnemone, string, number, number, number][] = [
    [buildStaghornCoral, '#d9606f', -0.42, 0.9, 0.24],
    [buildStaghornCoral, '#e2784f', 0.62, 0.78, 0.22],
    [buildFingerCoral, '#b07cc0', 0.05, 0.42, 0.24],
    [buildAnemone, '#e08aa8', -0.68, 0.3, 0.2],
    [buildStaghornCoral, '#d9606f', 0.34, 0.24, 0.26],
    [buildTubeSponge, '#e0a23e', -0.55, 0.42, 0.2],
    [buildTubeSponge, '#7f6fd0', 0.46, 0.5, 0.2],
    [buildAnemone, '#e9d6b0', 0.72, 0.45, 0.17],
    [buildFingerCoral, '#e58a45', -0.86, 0.34, 0.2],
    [buildBrainCoral, '#9aa552', -0.12, 0.2, 0.24],
    [buildPlateCoral, '#d9a05a', 0.56, 0.3, 0.26],
  ];
  const transform = new THREE.Matrix4();
  // Slow devices get every second coral.
  const kept = growths.filter((_, index) => detail >= 1 || index % 2 === 0);
  for (const [build, growthColor, along, up, scale] of kept) {
    const growth = new MeshBuilder(detail * HULL_CORAL_DETAIL);
    build(growth, new THREE.Color(growthColor), Math.floor(random.between(0, 900)));
    transform.compose(
      hullPoint(along, up, 1),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, random.between(0, 3), 0)),
      new THREE.Vector3().setScalar(scale),
    );
    ship.addObject(growth, transform);
  }

  mesh.addObject(
    ship,
    new THREE.Matrix4().compose(
      new THREE.Vector3(-0.15, -0.22, 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.13, 0, 0.075)),
      new THREE.Vector3(1, 1, 1),
    ),
  );
}

/** An open chest, overflowing with gold. */
export function buildTreasureChest(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const random = createRandom(seed);
  const iron = new THREE.Color('#4b4a45');
  const gold = new THREE.Color('#f0b52e');
  const width = 0.52;
  const depth = -CHEST_HINGE.z;
  const height = CHEST_HINGE.y;

  // Walls of planks, with an iron rim.
  mesh.addGrid(
    6,
    48,
    (row, column) => {
      const angle = column * Math.PI * 2;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      const square = Math.pow(Math.abs(c) ** 10 + Math.abs(s) ** 10, -1 / 10);
      const x = c * square * width;
      const isBand = row > 0.9;
      const out = isBand ? 1.03 : 1;
      const point = new THREE.Vector3(
        x * out,
        -0.08 + row * (height + 0.08),
        s * square * depth * out,
      );
      const seam = Math.abs(Math.sin(row * Math.PI * 3)) < 0.2 ? 0.55 : 1;
      return {
        point,
        finish: {
          color: isBand
            ? shade(iron, 0.7 + row * 0.6)
            : wood(color, point, (0.55 + row * 0.5) * seam, 0.6),
          grain: -0.4,
        },
      };
    },
    'up',
  );

  // The lid: half a barrel, seen from the inside too. It is built closed, and
  // the vertex shader turns it around the hinge.
  const onLid = (x: number, up: number, forward: number) =>
    new THREE.Vector3(x, height + up, forward);
  const LID = 1;
  for (const [radius, light] of [
    [depth, 1],
    [depth * 0.9, 0.4],
  ]) {
    mesh.addGrid(9, 16, (row, column) => {
      const x = (column * 2 - 1) * width;
      const angle = row * Math.PI;
      const point = onLid(x, Math.sin(angle) * radius * 0.85, -Math.cos(angle) * radius);
      return {
        point,
        finish: {
          phase: LID,
          color: wood(color, point, light * 0.95, 0.5),
          grain: -0.4,
        },
      };
    });
  }

  // Boards close the round ends.
  for (const side of [-1, 1]) {
    mesh.addGrid(2, 14, (row, column) => {
      const angle = column * Math.PI;
      const point = onLid(
        side * width * 0.985,
        Math.sin(angle) * depth * 0.84 * row,
        -Math.cos(angle) * depth * 0.98 * row,
      );
      return {
        point,
        finish: { phase: LID, color: wood(color, point, 0.72, 0.5), grain: -0.4 },
      };
    });
  }

  // Iron bands over the front and the lid, and a lock.
  const addPlate = (
    left: number,
    right: number,
    steps: number,
    pointAt: (x: number, along: number) => THREE.Vector3,
    phase = 0,
  ) =>
    mesh.addGrid(steps, 1, (row, column) => ({
      point: pointAt(left + (right - left) * column, row),
      finish: { phase, color: shade(iron, 0.75 + Math.sin(row * 40) * 0.12), grain: -0.3 },
    }));
  for (const middle of [-0.4, 0, 0.4]) {
    addPlate(
      middle - 0.045,
      middle + 0.045,
      3,
      (x, along) => new THREE.Vector3(x, height * (1 - along * 1.2), depth * 1.05),
    );
    for (const radius of [depth * 1.03, depth * 0.87]) {
      addPlate(
        middle - 0.045,
        middle + 0.045,
        9,
        (x, along) =>
          onLid(x, Math.sin(along * Math.PI) * radius * 0.85, -Math.cos(along * Math.PI) * radius),
        LID,
      );
    }
  }
  addPlate(
    -0.075,
    0.075,
    1,
    (x, along) => new THREE.Vector3(x, height * (0.98 - along * 0.36), depth * 1.08),
  );

  // A heap of gold, then loose coins on top and on the sand in front.
  mesh.addGrid(
    8,
    22,
    (row, column) => {
      const angle = column * Math.PI * 2;
      const lumps = bumps(Math.cos(angle) * row * 9 + seed, row * 7, Math.sin(angle) * row * 9);
      return {
        point: new THREE.Vector3(
          Math.cos(angle) * row * width * 0.94,
          height - 0.03 + (1 - row * row) * 0.17 + lumps * 0.025,
          Math.sin(angle) * row * depth * 0.92,
        ),
        finish: { color: shade(gold, 0.75 + lumps * 0.4), glow: 0.16, grain: -1 },
      };
    },
    'down',
  );

  for (let coin = 0; coin < 46; coin++) {
    const spilled = coin > 28;
    const angle = coin * 2.399963;
    const outward = Math.sqrt(random());
    const center = spilled
      ? new THREE.Vector3(
          random.between(-0.75, 0.75),
          random.between(-0.05, 0.02),
          random.between(0.36, 0.62),
        )
      : new THREE.Vector3(
          Math.cos(angle) * outward * width * 0.85,
          height + (1 - outward * outward) * 0.17 + 0.012,
          Math.sin(angle) * outward * depth * 0.8,
        );
    const axis = new THREE.Vector3(
      random.between(-0.6, 0.6),
      1,
      random.between(0, 0.9),
    ).normalize();
    const finish: Finish = {
      color: lighten(shade(gold, random.between(0.8, 1.05)), random.between(0, 0.25)),
      glow: 0.22,
    };
    mesh.addTube(
      [
        { center, radius: 0.045, finish },
        { center: center.clone().addScaledVector(axis, 0.012), radius: 0.045, finish },
        { center: center.clone().addScaledVector(axis, 0.0121), radius: 0.002, finish },
      ],
      8,
    );
  }
}
