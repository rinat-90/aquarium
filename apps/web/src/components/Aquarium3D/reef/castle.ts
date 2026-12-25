import * as THREE from 'three';
import { addSlab } from './masonry';
import { bumps, createRandom, type MeshBuilder } from './meshBuilder';
import { addBlade } from './plants';
import { stoneColor } from './stone';

const SLATE = new THREE.Color('#4d6480');
const MOSS = new THREE.Color('#6f8f35');
const WEED = new THREE.Color('#5c7a36');
const LAMP = new THREE.Color('#b56a24');
const IRON = new THREE.Color('#3a332e');
const BANNER = new THREE.Color('#8a2f2b');

/** How deep every castle stands in the sand. */
const FOOT = -0.12;

/** A place on a wall: across from 0 to 1, up from 0 to 1, and out of the wall. */
type OnWall = (across: number, up: number, out: number) => THREE.Vector3;

type Wall = {
  at: OnWall;
  rows: number;
  /** How many stones a row has. */
  stones: number | ((row: number) => number);
  seed: number;
  /** Darker where little light reaches. */
  light?: number;
  lightAt?: (up: number) => number;
  moss?: number;
  /** How far the stones stand out from their joints. */
  relief?: number;
  /** Roof slates stand out only at their lower edge. */
  slates?: boolean;
  /** Leaves out broken stones, by the middle of each. The ones below show their top. */
  keep?: (across: number, up: number) => boolean;
  /** A doorway: its middle, and half its width at a height. */
  opening?: { across: number; halfAt: (up: number) => number };
};

/**
 * The face of a wall, stone by stone. Only the side that people see is built, so
 * a whole castle takes fewer triangles than one round boulder for every stone.
 */
function addWall(mesh: MeshBuilder, color: THREE.Color, wall: Wall) {
  const { at, rows, stones, seed, light = 1, moss = 0.6, relief = 0.022, slates, keep } = wall;
  const random = createRandom(Math.floor(Math.abs(seed) * 613) + 11);

  const addStone = (from: number, to: number, low: number, high: number, isTopmost = false) => {
    const middle = at((from + to) / 2, (low + high) / 2, 0);
    const width = at(from, low, 0).distanceTo(at(to, low, 0));
    const height = at(from, low, 0).distanceTo(at(from, high, 0));
    const [insetX, insetY] = [Math.min(0.2, 0.014 / width), Math.min(0.2, 0.014 / height)].map(
      (share, axis) => share * (axis ? high - low : to - from),
    );
    // Rain of sand and algae left large stains across the stones.
    const stain = bumps(middle.x * 1.9 + seed, middle.y * 1.3 + 4, middle.z * 1.9);
    const damp = THREE.MathUtils.smoothstep(middle.y, -0.1, 0.55);
    const tone =
      light *
      (wall.lightAt?.((low + high) / 2) ?? 1) *
      random.between(0.72, 1.16) *
      (0.94 + 0.2 * stain) *
      (0.72 + 0.28 * damp);
    const out = random.between(-0.6, 0.45) * relief;
    const patch = bumps(middle.x * 3.1 + seed, middle.y * 2.3, middle.z * 3.1);

    const corners: [across: number, up: number, isTop: boolean][] = [
      [from, low, false],
      [to, low, false],
      [to, high, true],
      [from, high, true],
    ];
    const paint = (point: THREE.Vector3, shade: number, isTop: boolean) => {
      const result = stoneColor(color, point, tone * shade, slates ? 0.12 : 0.3);
      const settled = THREE.MathUtils.smoothstep(patch + (isTop ? 0.22 : 0), 0.18, 0.62) * moss;
      return result.lerp(MOSS.clone().multiplyScalar(tone * 0.7), settled * 0.75);
    };
    const face: number[] = [];
    const rim: number[] = [];
    const joint: number[] = [];
    for (const [across, up, isTop] of corners) {
      const x = across + (across === from ? insetX : -insetX);
      const y = up + (isTop ? -insetY : insetY);
      const lift = slates ? (isTop ? 0 : relief) : relief + out;
      const front = at(x, y, lift);
      const finish = { color: paint(front, isTop ? 1 : 0.88, isTop), grain: slates ? -0.3 : -0.8 };
      face.push(mesh.addPoint(front, finish));
      rim.push(mesh.addPoint(front, { ...finish, color: finish.color.clone() }));
      const back = at(across, up, -relief * 0.4);
      joint.push(mesh.addPoint(back, { color: paint(back, 0.42, false), grain: -0.4 }));
    }

    // The wall may run either way around, so look which way this stone faces.
    const [a, b, c] = [
      at(from, low, 0),
      at(to, low, 0).sub(at(from, low, 0)),
      at(from, high, 0).sub(at(from, low, 0)),
    ];
    const outward = at(from, low, 0.05).sub(a);
    const isTurned = b.cross(c).dot(outward) < 0;
    const quad = (p: number, q: number, r: number, s: number) => {
      if (isTurned) {
        mesh.addTriangle(p, r, q);
        mesh.addTriangle(p, s, r);
      } else {
        mesh.addTriangle(p, q, r);
        mesh.addTriangle(p, r, s);
      }
    };
    quad(face[0], face[1], face[2], face[3]);
    for (let side = 0; side < 4; side += 1) {
      const next = (side + 1) % 4;
      quad(joint[side], joint[next], rim[next], rim[side]);
    }
    if (isTopmost) {
      const inner = [to, from].map((across) => {
        const point = at(across, high, -0.075);
        return mesh.addPoint(point, { color: paint(point, 0.8, true), grain: -0.8 });
      });
      const outer = [to, from].map((across) => {
        const point = at(across, high, relief * 0.6);
        return mesh.addPoint(point, { color: paint(point, 1.05, true), grain: -0.8 });
      });
      quad(outer[1], outer[0], inner[0], inner[1]);
    }
  };

  for (let row = 0; row < rows; row += 1) {
    const [low, high] = [row / rows, (row + 1) / rows];
    const count = typeof stones === 'number' ? stones : stones(row);
    const shift = (row % 2) * 0.5;
    const cuts = [0];
    for (let index = 1; index <= count; index += 1) {
      const cut = (index - shift + random.between(-0.14, 0.14)) / count;
      if (cut > 0.02 && cut < 0.98) cuts.push(cut);
    }
    cuts.push(1);
    for (let index = 0; index < cuts.length - 1; index += 1) {
      const [from, to] = [cuts[index], cuts[index + 1]];
      const middle = (from + to) / 2;
      if (keep && !keep(middle, (low + high) / 2)) continue;
      const isTopmost = keep !== undefined && !slates && !keep(middle, high + 0.5 / rows);
      const half = wall.opening?.halfAt((low + high) / 2) ?? 0;
      if (!wall.opening || half <= 0) {
        addStone(from, to, low, high, isTopmost);
        continue;
      }
      const { across } = wall.opening;
      if (from < across - half) addStone(from, Math.min(to, across - half), low, high);
      if (to > across + half) addStone(Math.max(from, across + half), to, low, high);
    }
  }
}

/** A round wall that starts and ends at the back. */
const roundWall =
  (x: number, z: number, low: number, high: number, radius: number, top = radius): OnWall =>
  (across, up, out) => {
    const angle = (across * 2 - 1) * Math.PI;
    const reach = THREE.MathUtils.lerp(radius, top, up) + out;
    return new THREE.Vector3(
      x + Math.sin(angle) * reach,
      THREE.MathUtils.lerp(low, high, up),
      z + Math.cos(angle) * reach,
    );
  };

/** A straight wall. Turned by 0 it faces the glass. */
const flatWall =
  (center: THREE.Vector3, halfWidth: number, height: number, turn = 0): OnWall =>
  (across, up, out) =>
    new THREE.Vector3((across * 2 - 1) * halfWidth, up * height, out)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), turn)
      .add(center);

/** The floor on top of a tower. */
function addFloor(
  mesh: MeshBuilder,
  color: THREE.Color,
  x: number,
  y: number,
  z: number,
  r: number,
) {
  const sides = 14;
  const add = (point: THREE.Vector3) => {
    const patch = bumps(point.x * 9, point.y, point.z * 9);
    return mesh.addPoint(point, {
      color: stoneColor(color, point, 0.6, 0.5).lerp(MOSS, 0.25 + patch * 0.3),
      grain: -0.8,
    });
  };
  const middle = add(new THREE.Vector3(x, y, z));
  const rim = Array.from({ length: sides }, (_, side) => {
    const angle = (side / sides) * Math.PI * 2;
    return add(new THREE.Vector3(x + Math.sin(angle) * r, y, z + Math.cos(angle) * r));
  });
  rim.forEach((point, side) => mesh.addTriangle(middle, point, rim[(side + 1) % sides]));
}

/** Weeds that took hold on a ledge. */
function addWeeds(mesh: MeshBuilder, seed: number, x: number, y: number, z: number, size: number) {
  const random = createRandom(seed);
  for (let blade = 0; blade < 7; blade += 1) {
    const length = size * random.between(0.6, 1.2);
    addBlade(
      mesh,
      WEED.clone().offsetHSL(random.between(-0.03, 0.03), 0, random.between(-0.05, 0.05)),
      {
        start: new THREE.Vector3(
          x + random.between(-0.09, 0.09),
          y,
          z + random.between(-0.05, 0.05),
        ),
        lean: new THREE.Vector3(
          random.between(-0.35, 0.35),
          1,
          random.between(-0.1, 0.2),
        ).normalize(),
        length,
        width: size * 0.038,
        phase: seed + blade * 0.4,
        sway: length * 0.2,
        facing: random.between(-0.6, 0.6),
      },
      5,
    );
  }
}

/** A narrow window with a pointed top. A lamp still burns behind it, brighter in the evening. */
function addWindow(
  mesh: MeshBuilder,
  color: THREE.Color,
  at: OnWall,
  window: { across: number; up: number; width: number; height: number; seed: number },
) {
  const { across, up, width, height, seed } = window;
  const place = (x: number, y: number, out: number) => at(across + x * width, up + y * height, out);
  const outline: [number, number][] = [
    [-0.5, 0],
    [0.5, 0],
    [0.5, 0.62],
    [0.32, 0.86],
    [0, 1.04],
    [-0.32, 0.86],
    [-0.5, 0.62],
  ];
  const middle = mesh.addPoint(place(0, 0.4, 0.036), {
    color: LAMP,
    glow: 0.55,
  });
  const pane = outline.map(([x, y]) =>
    mesh.addPoint(place(x, y, 0.036), {
      color: LAMP.clone().multiplyScalar(0.16),
      glow: 0.4,
    }),
  );
  pane.forEach((point, index) => mesh.addTriangle(middle, point, pane[(index + 1) % pane.length]));

  // The frame, and a bar down the middle.
  const random = createRandom(seed);
  const strip = (line: [number, number][], thick: number, shade: number, isOpen = false) => {
    const count = isOpen ? line.length - 1 : line.length;
    for (let index = 0; index < count; index += 1) {
      const [from, to] = [line[index], line[(index + 1) % line.length]];
      const [dx, dy] = [(to[0] - from[0]) * 0.6, to[1] - from[1]];
      const length = Math.hypot(dx, dy);
      const [nx, ny] = [(dy / length) * thick * 1.7, (-dx / length) * thick];
      const tone = shade * random.between(0.9, 1.15);
      const corner = ([x, y]: [number, number], side: number, out: number, light: number) => {
        const point = place(x + nx * side, y + ny * side, out);
        return mesh.addPoint(point, {
          color: stoneColor(color, point, tone * light, 0.2),
          grain: -0.6,
        });
      };
      const inner = [from, to].map((end) => corner(end, -0.1, 0.02, 0.4));
      const front = [from, to].map((end) => corner(end, 0, 0.062, 1));
      const edge = [from, to].map((end) => corner(end, 1, 0.056, 0.95));
      const outer = [from, to].map((end) => corner(end, 1.15, 0.005, 0.6));
      const rows = [inner, front, edge, outer];
      for (let row = 0; row < 3; row += 1) {
        const [a, b] = rows[row];
        const [c, d] = rows[row + 1];
        mesh.addTriangle(a, c, b);
        mesh.addTriangle(b, c, d);
      }
    }
  };
  strip(outline, 0.2, 1.1);
  const bar = [-0.05, 0.05].flatMap((x) =>
    [0, 1].map((y) => mesh.addPoint(place(x * 1.4, y, 0.042), { color: IRON })),
  );
  mesh.addTriangle(bar[0], bar[2], bar[1]);
  mesh.addTriangle(bar[1], bar[2], bar[3]);
}

type Tower = {
  x: number;
  z: number;
  radius: number;
  height: number;
  seed: number;
  /** The upper part has come down. */
  broken?: boolean;
  /** Height of the pointed roof. */
  roof?: number;
  windows: [angle: number, up: number][];
};

function addTower(mesh: MeshBuilder, color: THREE.Color, tower: Tower) {
  const { x, z, radius, height, seed, broken, roof, windows } = tower;
  const row = 0.092;
  const around = Math.max(8, Math.round((radius * Math.PI * 2) / 0.165));
  const top = FOOT + height;
  const rows = Math.round(height / row);
  // The jagged edge of a broken tower, lowest towards the front and one side.
  const edgeAt = (across: number) =>
    0.8 + 0.2 * Math.sin((across - 0.42) * Math.PI * 2 - 1.5) + 0.07 * Math.sin(across * 31 + seed);

  const shaft = roundWall(x, z, FOOT, top, radius * 1.06, radius);
  addWall(mesh, color, {
    at: shaft,
    rows,
    stones: around,
    seed,
    keep: broken ? (across, up) => up < edgeAt(across) : undefined,
  });

  for (const [angle, up] of windows) {
    addWindow(mesh, color, shaft, {
      across: 0.5 + angle / (Math.PI * 2),
      up: up / height,
      width: 0.11 / (radius * Math.PI * 2),
      height: 0.24 / height,
      seed: seed + up * 10,
    });
  }

  if (broken) {
    // Its inside, and the rubble that filled it.
    addWall(mesh, color, {
      at: (across, up, out) =>
        roundWall(x, z, FOOT + height * 0.45, top, radius - 0.075)(across, up, -out),
      rows: Math.round((height * 0.55) / row),
      stones: around - 1,
      seed: seed + 3,
      light: 0.5,
      keep: (across, up) => 0.45 + up * 0.55 < edgeAt(across) - 0.02,
    });
    addFloor(mesh, color, x, FOOT + height * 0.52, z, radius - 0.06);
    addWeeds(mesh, seed + 5, x, FOOT + height * 0.52, z, 0.5);
    return;
  }

  // A crown that stands out, on a ring of brackets.
  const crown = radius * 1.24;
  addWall(mesh, color, {
    at: roundWall(x, z, top - 0.12, top, radius * 0.98, crown),
    rows: 1,
    stones: around * 2,
    seed: seed + 5,
    light: 0.62,
    moss: 0.2,
    relief: 0.03,
  });
  addWall(mesh, color, {
    at: roundWall(x, z, top, top + 0.13, crown),
    rows: 1,
    stones: around,
    seed: seed + 6,
    moss: 0.9,
  });
  addFloor(mesh, color, x, top + 0.1, z, crown);
  const teeth = Math.max(7, Math.round(around * 0.55));
  for (let tooth = 0; tooth < teeth; tooth += 1) {
    const angle = (tooth / teeth) * Math.PI * 2;
    addSlab(mesh, color, {
      center: new THREE.Vector3(
        x + Math.sin(angle) * (crown - 0.03),
        top + 0.19,
        z + Math.cos(angle) * (crown - 0.03),
      ),
      half: new THREE.Vector3((crown * Math.PI * 0.56) / teeth, 0.085, 0.045),
      turnY: angle,
      seed: seed + tooth * 1.3,
      moss: 0.7,
    });
  }

  if (!roof) return;
  // The roof stands on a short drum, and people could walk around it.
  const drum = radius * 0.86;
  const eaves = top + 0.24;
  addWall(mesh, color, {
    at: roundWall(x, z, top + 0.08, eaves, drum),
    rows: 1,
    stones: around,
    seed: seed + 8,
    light: 0.7,
  });
  const wide = radius * 1.08;
  const slate = color.clone().lerp(SLATE, 0.85);
  const roofRows = Math.round(roof / 0.095);
  // Boards below the slates show where some are missing.
  mesh.addGrid(
    1,
    12,
    (up, across) => {
      const point = roundWall(x, z, eaves - 0.02, eaves + roof, wide - 0.03, 0)(across, up, 0);
      return { point, finish: { color: new THREE.Color('#2c2620') } };
    },
    'up',
  );
  addWall(mesh, slate, {
    at: roundWall(x, z, eaves - 0.02, eaves + roof, wide, 0.012),
    rows: roofRows,
    stones: (index) => Math.max(5, Math.round(around * 1.25 * (1 - index / roofRows))),
    seed: seed + 9,
    slates: true,
    moss: 0.55,
    relief: 0.024,
    keep: (across, up) => bumps(across * 40 + seed, up * 17, 2) > -0.62,
  });

  // A pole with what is left of a banner.
  const tip = eaves + roof;
  mesh.addTube(
    [-0.06, 0.12, 0.3].map((up) => ({
      center: new THREE.Vector3(x, tip + up, z),
      radius: 0.012,
      finish: { color: IRON },
    })),
    5,
  );
  mesh.addGrid(9, 8, (along, up) => {
    const torn = along > 0.86 ? (0.5 - Math.abs(((up * 3) % 1) - 0.5)) * 0.16 : 0;
    const faded = 0.65 + 0.35 * bumps(along * 6, up * 5, seed);
    return {
      point: new THREE.Vector3(
        x + 0.01 + (along - torn) * 0.42,
        tip + 0.29 - up * 0.17 * (1 - along * 0.45) - along * 0.05,
        z + 0.035 * Math.sin(along * 7),
      ),
      finish: {
        color: BANNER.clone().multiplyScalar(0.7 + faded * 0.35),
        sway: along * along * 0.09,
        phase: seed - along * 2.4,
      },
    };
  });
}

/** Stones along the top of a straight wall. */
function addBattlements(
  mesh: MeshBuilder,
  color: THREE.Color,
  from: THREE.Vector3,
  to: THREE.Vector3,
  teeth: number,
  seed: number,
  missing: readonly number[] = [],
) {
  const turnY = -Math.atan2(to.z - from.z, to.x - from.x);
  const length = from.distanceTo(to);
  addSlab(mesh, color, {
    center: from
      .clone()
      .lerp(to, 0.5)
      .setY(from.y + 0.03),
    half: new THREE.Vector3(length / 2 + 0.03, 0.035, 0.085),
    turnY,
    seed,
  });
  for (let tooth = 0; tooth < teeth; tooth += 1) {
    if (missing.includes(tooth)) continue;
    addSlab(mesh, color, {
      center: from
        .clone()
        .lerp(to, (tooth + 0.5) / teeth)
        .setY(from.y + 0.14),
      half: new THREE.Vector3((length / teeth) * 0.31, 0.085, 0.055),
      turnY,
      seed: seed + tooth * 1.7,
    });
  }
}

/** Stones that came down, half in the sand. */
function addRubble(
  mesh: MeshBuilder,
  color: THREE.Color,
  places: [x: number, z: number, size: number][],
  seed: number,
) {
  const random = createRandom(seed + 41);
  for (const [x, z, size] of places) {
    addSlab(mesh, color, {
      center: new THREE.Vector3(x, size * 0.2, z),
      half: new THREE.Vector3(size * random.between(0.9, 1.3), size * 0.62, size * 0.75),
      turnY: random.between(-1, 1),
      turnZ: random.between(-0.35, 0.35),
      seed: seed + x * 5,
    });
  }
}

/** A castle that sank: a gate house, a keep and two towers, one of them broken. */
export function buildCastle(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  // The gate house.
  const gate = { half: 0.56, height: 1.02, front: 0.3, back: -0.16 };
  const door = { half: 0.235, straight: 0.36, top: 0.62 };
  /** Half the width of the pointed doorway at a height above the sand. */
  const doorAt = (y: number) => {
    if (y < door.straight) return door.half;
    const share = (y - door.straight) / (door.top - door.straight);
    return share >= 1 ? 0 : door.half * Math.sqrt(1 - share ** 1.7);
  };
  for (const [z, turn, light] of [
    [gate.front, 0, 1],
    [gate.back, Math.PI, 0.8],
  ]) {
    const height = gate.height - FOOT;
    addWall(mesh, color, {
      at: flatWall(new THREE.Vector3(0, FOOT, z), gate.half, height, turn),
      rows: 12,
      stones: 7,
      seed: seed + turn,
      light,
      opening: { across: 0.5, halfAt: (up) => doorAt(FOOT + up * height) / (gate.half * 2) },
    });
  }
  // The dark passage, from the left foot over the top to the right one.
  const arch = (share: number) => {
    const side = share < 0.5 ? -1 : 1;
    const up = 1 - Math.abs(share * 2 - 1);
    const y = up < 0.5 ? FOOT + (door.straight - FOOT) * up * 2 : 0;
    if (up < 0.5) return new THREE.Vector2(side * door.half, y);
    const angle = (up - 0.5) * Math.PI;
    const height = door.straight + (door.top - door.straight) * Math.sin(angle);
    return new THREE.Vector2(side * doorAt(Math.min(door.top, height)), height);
  };
  addWall(mesh, color, {
    at: (across, up, out) => {
      const { x, y } = arch(up);
      const inward = new THREE.Vector2(-x, up > 0.25 && up < 0.75 ? 0.2 - y : 0).normalize();
      return new THREE.Vector3(
        x + inward.x * out,
        y + inward.y * out,
        THREE.MathUtils.lerp(gate.back, gate.front, across),
      );
    },
    rows: 16,
    stones: 2,
    seed: seed + 2,
    light: 0.45,
    moss: 0.3,
    relief: 0.012,
  });
  // Wedges around the doorway.
  const wedges = 11;
  for (let wedge = 0; wedge < wedges; wedge += 1) {
    const share = 0.13 + (wedge / (wedges - 1)) * 0.74;
    const here = arch(share);
    const ahead = arch(share + 0.02).sub(arch(share - 0.02));
    const turn = Math.atan2(ahead.y, ahead.x);
    addSlab(mesh, color, {
      center: new THREE.Vector3(
        here.x - Math.sin(turn) * 0.055,
        here.y + Math.cos(turn) * 0.055,
        gate.front + 0.015,
      ),
      half: new THREE.Vector3(0.056, wedge === 5 ? 0.095 : 0.07, 0.055),
      turnZ: turn,
      seed: seed + wedge * 2.1,
      light: 1.12,
      moss: 0.3,
    });
  }
  // The grid of the gate got stuck half way up.
  for (let bar = -2; bar <= 2; bar += 1) {
    const x = bar * 0.088;
    mesh.addTube(
      [door.top, 0.42, 0.36].map((y, index) => ({
        center: new THREE.Vector3(x, y, gate.front - 0.13),
        radius: index === 2 ? 0.004 : 0.014,
        finish: { color: IRON, grain: -0.6 },
      })),
      5,
    );
  }
  for (const y of [0.45, 0.54]) {
    mesh.addTube(
      [-1, 1].map((side) => ({
        center: new THREE.Vector3(side * doorAt(y), y, gate.front - 0.13),
        radius: 0.012,
        finish: { color: IRON, grain: -0.6 },
      })),
      5,
    );
  }
  const corners = [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ].map(
    ([x, z]) =>
      new THREE.Vector3(x * gate.half, gate.height, z > 0 ? gate.front - 0.03 : gate.back + 0.03),
  );
  addBattlements(mesh, color, corners[0], corners[1], 6, seed + 4, [4]);
  addBattlements(mesh, color, corners[2], corners[3], 6, seed + 5, [1, 2]);
  for (const x of [-0.27, 0.27]) {
    addSlab(mesh, color, {
      center: new THREE.Vector3(x, gate.height - 0.02, (gate.front + gate.back) / 2),
      half: new THREE.Vector3(0.28, 0.02, 0.2),
      seed: seed + x,
      light: 0.8,
    });
  }

  // The keep behind it.
  const keep = { x: 0.26, z: -0.52, half: 0.4, height: 1.86 };
  const fallen = (side: number, across: number, up: number) => {
    // One corner has come down.
    const corner = side === 0 ? 1 - across : side === 3 ? across : 1;
    return up < 0.86 + corner * 0.5 + 0.03 * Math.sin(across * 23);
  };
  for (let side = 0; side < 4; side += 1) {
    const turn = (side * Math.PI) / 2;
    const at = flatWall(
      new THREE.Vector3(
        keep.x + Math.sin(turn) * keep.half,
        FOOT,
        keep.z + Math.cos(turn) * keep.half,
      ),
      keep.half,
      keep.height - FOOT,
      turn,
    );
    addWall(mesh, color, {
      at,
      rows: 21,
      stones: 5,
      seed: seed + 20 + side,
      // Seen through the gate, its foot lies in the shade.
      lightAt: (up) => (side === 0 ? THREE.MathUtils.smoothstep(up, 0.34, 0.5) * 0.85 + 0.15 : 1),
      keep: (across, up) => fallen(side === 1 ? 3 : side, side === 1 ? 1 - across : across, up),
    });
    for (const across of side % 2 === 0 ? [0.29, 0.68] : [0.5]) {
      addWindow(mesh, color, at, {
        across,
        up: 0.7,
        width: 0.15 / (keep.half * 2),
        height: 0.3 / (keep.height - FOOT),
        seed: seed + side + across,
      });
    }
  }
  addSlab(mesh, color, {
    center: new THREE.Vector3(keep.x, keep.height - 0.3, keep.z),
    half: new THREE.Vector3(keep.half - 0.03, 0.03, keep.half - 0.03),
    seed: seed + 30,
    light: 0.55,
  });
  const top = [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ].map(
    ([x, z]) =>
      new THREE.Vector3(
        keep.x + x * (keep.half - 0.03),
        keep.height,
        keep.z + z * (keep.half - 0.03),
      ),
  );
  addBattlements(mesh, color, top[0], top[0].clone().lerp(top[1], 0.62), 3, seed + 31);
  addBattlements(mesh, color, top[2], top[3], 5, seed + 32, [0]);
  addBattlements(mesh, color, top[3], top[0], 5, seed + 33);

  addTower(mesh, color, {
    x: -0.86,
    z: 0.02,
    radius: 0.33,
    height: 1.62,
    roof: 0.92,
    seed: seed + 50,
    windows: [
      [0.12, 0.82],
      [-0.55, 1.18],
      [0.62, 1.24],
      [2.7, 1.02],
    ],
  });
  addTower(mesh, color, {
    x: 0.84,
    z: 0.08,
    radius: 0.31,
    height: 1.42,
    broken: true,
    seed: seed + 70,
    windows: [
      [-0.2, 0.62],
      [2.9, 0.5],
    ],
  });

  addRubble(
    mesh,
    color,
    [
      [1.22, 0.42, 0.11],
      [0.98, 0.62, 0.085],
      [0.62, 0.56, 0.07],
      [-0.5, 0.52, 0.065],
      [-1.26, 0.36, 0.08],
    ],
    seed,
  );
  addWeeds(mesh, seed + 81, -0.36, gate.height + 0.02, gate.front - 0.12, 0.3);
  addWeeds(mesh, seed + 82, 0.46, 0, 0.42, 0.42);
  addWeeds(mesh, seed + 83, -1.14, 0, 0.36, 0.5);
}

/** One tower of a castle, on a mound of its own stones. */
export function buildCastleTower(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  addTower(mesh, color, {
    x: 0,
    z: 0,
    radius: 0.42,
    height: 1.42,
    roof: 1,
    seed,
    windows: [
      [0.05, 0.92],
      [-0.72, 0.5],
      [0.8, 0.62],
    ],
  });
  addRubble(
    mesh,
    color,
    [
      [-0.55, 0.3, 0.11],
      [0.5, 0.42, 0.12],
      [0.66, 0.1, 0.085],
      [-0.3, 0.55, 0.07],
    ],
    seed,
  );
  addWeeds(mesh, seed + 3, 0.28, 0, 0.52, 0.42);
}
