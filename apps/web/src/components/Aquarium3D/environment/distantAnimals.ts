import * as THREE from 'three';

/**
 * Large animals that pass far behind the tank. Water hides their details, so each
 * is a small model of its own with one color for every point. They look along x and
 * are one unit long, or one unit wide for a manta ray.
 */
export type DistantAnimalId = 'humpback' | 'sperm-whale' | 'dolphin' | 'manta' | 'jellyfish';

type Point = readonly [x: number, y: number, z: number];
type Color = readonly [r: number, g: number, b: number];
type Paint = (x: number, y: number, z: number) => Color;

export type DistantAnimal = {
  build: () => THREE.BufferGeometry;
  /** GLSL that moves `body`, and may tilt `turned`, its normal. aBeat is the phase and the strength. */
  motion: string;
  /** GLSL that adds to `color` what is too fine for the points of the model. */
  skin?: string;
  /** Radians in a second. */
  beat: number;
  /** Light of its own, from 0 to 1. */
  glow?: number;
};

const colorOf = (hex: string): Color => {
  const { r, g, b } = new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);
  return [r, g, b];
};
const mixColors = (a: Color, b: Color, share: number): Color => [
  a[0] + (b[0] - a[0]) * share,
  a[1] + (b[1] - a[1]) * share,
  a[2] + (b[2] - a[2]) * share,
];
const { smoothstep } = THREE.MathUtils;

function createShape() {
  const positions: number[] = [];
  const colors: number[] = [];
  const flaps: number[] = [];
  const indices: number[] = [];

  /** Rings of points, each the same length, joined into a skin. */
  const addRings = (
    rings: Point[][],
    paint: Paint,
    flap: (point: Point) => number,
    flip = false,
  ) => {
    const first = positions.length / 3;
    const sides = rings[0].length;
    for (const point of rings.flat()) {
      positions.push(...point);
      colors.push(...paint(...point));
      flaps.push(flap(point));
    }
    for (let ring = 0; ring < rings.length - 1; ring += 1) {
      for (let side = 0; side < sides; side += 1) {
        const a = first + ring * sides + side;
        const b = first + ring * sides + ((side + 1) % sides);
        if (flip) indices.push(a, a + sides, b, b, a + sides, b + sides);
        else indices.push(a, b, a + sides, b, b + sides, a + sides);
      }
    }
  };

  return {
    addRings,

    /** A body from nose to tail. A higher boxiness makes it less round. */
    addBody(
      stations: (readonly [x: number, top: number, bottom: number, halfWidth: number])[],
      paint: Paint,
      { rings = 26, sides = 16, boxiness = 2 } = {},
    ) {
      const curve = [1, 2, 3].map(
        (part) => new THREE.SplineCurve(stations.map((it) => new THREE.Vector2(it[0], it[part]))),
      );
      const at = new THREE.Vector2();
      const round = (value: number) => Math.sign(value) * Math.abs(value) ** (2 / boxiness);
      addRings(
        Array.from({ length: rings }, (_, ring) => {
          // Closer together at the nose, where the shape changes most.
          const along = (ring / (rings - 1)) ** 1.25;
          const { x, y: top } = curve[0].getPoint(along, at);
          const topY = top;
          const ringX = x;
          const bottomY = curve[1].getPoint(along, at).y;
          const wide = Math.max(0.001, curve[2].getPoint(along, at).y);
          const middle = (topY + bottomY) / 2;
          const tall = Math.max(0.001, (topY - bottomY) / 2);
          return Array.from({ length: sides }, (_, side): Point => {
            const angle = (side / sides) * Math.PI * 2;
            return [ringX, middle + round(Math.sin(angle)) * tall, round(Math.cos(angle)) * wide];
          });
        }),
        paint,
        () => 0,
      );
    },

    /**
     * A flat fin from root to tip. Every section says where its front edge is, how
     * long it is from front to back, and how thick.
     */
    addFin(
      sections: (readonly [front: Point, chord: number, thick: number])[],
      paint: Paint,
      { upright = false, flap = 0 } = {},
    ) {
      const root = sections[0][0];
      const outline = [
        [0, 0],
        [0.22, 0.5],
        [0.6, 0.38],
        [1, 0],
        [0.6, -0.38],
        [0.22, -0.5],
      ] as const;
      const [dy, dz] = [1, 2].map((axis) => sections[sections.length - 1][0][axis] - root[axis]);
      addRings(
        sections.map(([[x, y, z], chord, thick]) =>
          outline.map(([back, side]): Point => [
            x - back * chord,
            y + (upright ? 0 : side * thick),
            z + (upright ? side * thick : 0),
          ]),
        ),
        paint,
        ([, y, z]) => flap * Math.hypot(y - root[1], z - root[2]),
        upright ? dy > 0 : dz < 0,
      );
    },

    finish() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));
      geometry.setAttribute('aFlap', new THREE.Float32BufferAttribute(flaps, 1));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      return geometry;
    },
  };
}

const bothSides = (add: (side: 1 | -1) => void) => {
  add(1);
  add(-1);
};

/** Two lobes with a notch between them, flat on the water. */
function addFlukes(
  shape: ReturnType<typeof createShape>,
  x: number,
  span: number,
  chord: number,
  paint: Paint,
) {
  bothSides((side) =>
    shape.addFin(
      [
        [[x + chord * 0.35, 0, 0], chord * 0.95, 0.016],
        [[x + chord * 0.1, 0, side * span * 0.3], chord * 1.05, 0.012],
        [[x - chord * 0.35, 0, side * span * 0.7], chord * 0.75, 0.008],
        [[x - chord * 1.0, 0, side * span], chord * 0.12, 0.003],
      ],
      paint,
    ),
  );
}

function buildHumpback() {
  const shape = createShape();
  const [back, side, belly] = ['#283947', '#40566a', '#d3dee0'].map(colorOf);
  const skin: Paint = (x, y) => {
    const pale = (1 - smoothstep(y, -0.085, -0.045)) * smoothstep(x, -0.2, 0.05);
    return mixColors(mixColors(side, back, smoothstep(y, -0.03, 0.05)), belly, pale * 0.9);
  };
  shape.addBody(
    [
      [0.5, -0.012, -0.024, 0.008],
      [0.47, 0.014, -0.044, 0.036],
      [0.4, 0.034, -0.076, 0.062],
      [0.3, 0.054, -0.108, 0.086],
      [0.18, 0.076, -0.124, 0.102],
      [0.06, 0.088, -0.116, 0.104],
      [-0.06, 0.088, -0.094, 0.092],
      [-0.18, 0.074, -0.066, 0.068],
      [-0.3, 0.048, -0.04, 0.042],
      [-0.4, 0.027, -0.022, 0.021],
      [-0.47, 0.012, -0.01, 0.009],
    ],
    skin,
  );
  shape.addFin(
    [
      [[-0.08, 0.072, 0], 0.16, 0.034],
      [[-0.14, 0.092, 0], 0.075, 0.018],
      [[-0.175, 0.103, 0], 0.035, 0.01],
      [[-0.2, 0.107, 0], 0.008, 0.003],
    ],
    () => back,
    { upright: true },
  );
  // The longest arms of all whales, white below and along the front.
  const arm: Paint = (_, y, z) =>
    mixColors(side, belly, 0.25 + 0.4 * smoothstep(Math.hypot(y, z), 0.12, 0.3));
  bothSides((hand) =>
    shape.addFin(
      [
        [[0.23, -0.07, hand * 0.07], 0.085, 0.026],
        [[0.215, -0.1, hand * 0.13], 0.092, 0.022],
        [[0.17, -0.135, hand * 0.22], 0.078, 0.016],
        [[0.1, -0.16, hand * 0.3], 0.052, 0.01],
        [[0.045, -0.168, hand * 0.34], 0.015, 0.004],
      ],
      arm,
      { flap: 0.32 },
    ),
  );
  addFlukes(shape, -0.46, 0.18, 0.085, (_, y) => (y < -0.002 ? mixColors(side, belly, 0.5) : back));
  return shape.finish();
}

function buildSpermWhale() {
  const shape = createShape();
  const [back, side, pale] = ['#39434f', '#55616d', '#a9b4ba'].map(colorOf);
  const skin: Paint = (x, y) => {
    const lips = smoothstep(x, 0.2, 0.3) * (1 - smoothstep(y, -0.07, -0.035));
    return mixColors(mixColors(side, back, smoothstep(y, -0.05, 0.05)), pale, lips * 0.7);
  };
  // A third of the whale is its square head.
  shape.addBody(
    [
      [0.5, 0.03, -0.0, 0.012],
      [0.494, 0.068, -0.03, 0.044],
      [0.46, 0.086, -0.048, 0.062],
      [0.34, 0.092, -0.062, 0.074],
      [0.2, 0.088, -0.088, 0.084],
      [0.06, 0.084, -0.102, 0.088],
      [-0.08, 0.076, -0.09, 0.076],
      [-0.22, 0.06, -0.06, 0.052],
      [-0.34, 0.038, -0.034, 0.032],
      [-0.42, 0.022, -0.02, 0.018],
      [-0.47, 0.012, -0.01, 0.009],
    ],
    skin,
    { boxiness: 2.5, rings: 30 },
  );
  // The narrow jaw below it.
  shape.addBody(
    [
      [0.41, -0.062, -0.07, 0.006],
      [0.36, -0.058, -0.078, 0.013],
      [0.26, -0.06, -0.094, 0.026],
      [0.16, -0.06, -0.09, 0.03],
    ],
    () => mixColors(side, pale, 0.45),
    { rings: 7, sides: 8 },
  );
  // A low hump and a few knuckles instead of a fin.
  for (const [x, height, long] of [
    [-0.1, 0.022, 0.15],
    [-0.23, 0.014, 0.06],
    [-0.3, 0.01, 0.05],
  ]) {
    const y = 0.07 - Math.max(0, -0.1 - x) * 0.16;
    shape.addFin(
      [
        [[x, y - 0.012, 0], long, 0.03],
        [[x - long * 0.14, y + height * 0.6, 0], long * 0.68, 0.022],
        [[x - long * 0.3, y + height * 0.94, 0], long * 0.36, 0.014],
        [[x - long * 0.46, y + height, 0], long * 0.08, 0.006],
      ],
      () => back,
      { upright: true },
    );
  }
  bothSides((hand) =>
    shape.addFin(
      [
        [[0.17, -0.06, hand * 0.07], 0.07, 0.02],
        [[0.15, -0.09, hand * 0.12], 0.07, 0.015],
        [[0.1, -0.115, hand * 0.155], 0.035, 0.006],
      ],
      () => side,
      { flap: 0.25 },
    ),
  );
  addFlukes(shape, -0.46, 0.15, 0.1, () => back);
  return shape.finish();
}

function buildDolphin() {
  const shape = createShape();
  const [back, side, belly] = ['#36566f', '#86a0b2', '#e3ebeb'].map(colorOf);
  const skin: Paint = (x, y) => {
    // The dark cape is lowest under the fin.
    const cape = 0.035 + Math.abs(x - 0.02) * 0.05;
    return mixColors(
      mixColors(belly, side, smoothstep(y, -0.062, -0.025)),
      back,
      smoothstep(y, cape - 0.03, cape + 0.02),
    );
  };
  shape.addBody(
    [
      [0.5, -0.02, -0.034, 0.008],
      [0.47, -0.008, -0.044, 0.018],
      [0.42, 0.002, -0.052, 0.027],
      [0.39, 0.034, -0.058, 0.042],
      [0.33, 0.064, -0.072, 0.062],
      [0.22, 0.088, -0.09, 0.08],
      [0.08, 0.098, -0.096, 0.086],
      [-0.06, 0.088, -0.084, 0.074],
      [-0.2, 0.062, -0.054, 0.048],
      [-0.32, 0.036, -0.03, 0.026],
      [-0.41, 0.02, -0.015, 0.013],
      [-0.46, 0.01, -0.008, 0.007],
    ],
    skin,
    { rings: 24, sides: 14 },
  );
  shape.addFin(
    [
      [[0.08, 0.082, 0], 0.16, 0.022],
      [[0.015, 0.135, 0], 0.1, 0.014],
      [[-0.045, 0.175, 0], 0.055, 0.008],
      [[-0.085, 0.192, 0], 0.014, 0.003],
    ],
    () => back,
    { upright: true },
  );
  bothSides((hand) =>
    shape.addFin(
      [
        [[0.24, -0.055, hand * 0.06], 0.075, 0.018],
        [[0.2, -0.09, hand * 0.11], 0.06, 0.012],
        [[0.13, -0.115, hand * 0.155], 0.018, 0.004],
      ],
      () => mixColors(back, side, 0.35),
      { flap: 0.2 },
    ),
  );
  addFlukes(shape, -0.45, 0.13, 0.07, () => back);
  return shape.finish();
}

function buildManta() {
  const shape = createShape();
  const [back, patch, belly] = ['#22323f', '#d3dfe2', '#e8efee'].map(colorOf);
  const skin: Paint = (x, y, z) => {
    if (y < -0.001) return mixColors(belly, back, 0.75 * smoothstep(Math.abs(z), 0.3, 0.46));
    // Two pale shoulders.
    const shoulder = Math.exp(-(((Math.abs(z) - 0.11) / 0.06) ** 2) - ((x - 0.1) / 0.045) ** 2);
    return mixColors(back, patch, shoulder * 0.9);
  };
  // Front edge, length from front to back, thickness, at every distance from the middle.
  const wing = [
    [0, 0.185, 0.43, 0.08],
    [0.06, 0.19, 0.42, 0.076],
    [0.12, 0.165, 0.36, 0.058],
    [0.2, 0.125, 0.285, 0.038],
    [0.29, 0.07, 0.2, 0.024],
    [0.38, 0, 0.125, 0.014],
    [0.46, -0.085, 0.055, 0.008],
    [0.5, -0.15, 0.012, 0.003],
  ];
  const sections = [
    ...wing
      .slice(1)
      .reverse()
      .map((it) => [-1, it] as const),
    ...wing.map((it) => [1, it] as const),
  ];
  const across = 7;
  shape.addRings(
    sections.map(([side, [z, front, chord, thick]]) =>
      Array.from({ length: across * 2 }, (_, index): Point => {
        const over = index < across;
        const back_ = over ? index / across : 1 - (index - across) / across;
        const tall = Math.sin(Math.PI * Math.sqrt(back_)) * thick * (over ? 0.55 : -0.45);
        return [front - back_ * chord, tall, side * z];
      }),
    ),
    skin,
    () => 0,
  );
  // The two horns that lead water into its mouth.
  bothSides((side) =>
    shape.addFin(
      [
        [[0.27, -0.03, side * 0.075], 0.1, 0.012],
        [[0.265, 0.0, side * 0.082], 0.1, 0.016],
        [[0.22, 0.02, side * 0.085], 0.05, 0.01],
      ],
      () => back,
      { upright: true },
    ),
  );
  shape.addBody(
    [
      [-0.2, 0.014, -0.01, 0.014],
      [-0.4, 0.006, -0.002, 0.005],
      [-0.66, 0.003, 0.001, 0.002],
    ],
    () => back,
    { rings: 6, sides: 5 },
  );
  return shape.finish();
}

function buildJellyfish() {
  const shape = createShape();
  const [bell, rim, arms] = ['#7fb4ff', '#c9f2ff', '#a58cff'].map(colorOf);
  const sides = 18;
  // Over the top, around the rim, and a little way back inside.
  const profile = [
    [0.004, 0.2],
    [0.09, 0.19],
    [0.165, 0.15],
    [0.215, 0.085],
    [0.235, 0.015],
    [0.225, -0.03],
    [0.19, -0.02],
    [0.1, 0.03],
  ];
  shape.addRings(
    profile.map(([radius, y]) =>
      Array.from({ length: sides }, (_, side): Point => {
        const angle = (side / sides) * Math.PI * 2;
        // Lappets along the rim.
        const wave = y < 0.05 ? 0.014 * Math.cos(angle * 9) : 0;
        return [Math.cos(angle) * radius, y + wave, Math.sin(angle) * radius];
      }),
    ),
    (_, y) => mixColors(rim, bell, smoothstep(y, -0.02, 0.08)),
    () => 1,
  );
  const addArm = (angle: number, radius: number, length: number, wide: number, color: Color) => {
    const [cx, cz] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
    const rings = 9;
    shape.addRings(
      Array.from({ length: rings }, (_, ring) => {
        const down = ring / (rings - 1);
        const thick = wide * (1 - 0.85 * down) * (1 + 0.35 * Math.sin(ring * 2.1 + angle * 3));
        return [0, 1, 2].map((corner): Point => {
          const turn = (corner / 3) * Math.PI * 2;
          return [cx + Math.cos(turn) * thick, 0.02 - down * length, cz + Math.sin(turn) * thick];
        });
      }),
      () => color,
      () => 0,
    );
  };
  for (let arm = 0; arm < 4; arm += 1) addArm(arm * 1.57 + 0.4, 0.05, 0.5, 0.026, arms);
  for (let thread = 0; thread < 10; thread += 1) {
    addArm(thread * 0.628, 0.2, 0.62 + 0.16 * Math.sin(thread * 2.3), 0.006, rim);
  }
  return shape.finish();
}

/** A whale beats its tail up and down, and the wave grows on its way from the chest. */
const tailBeat = (reach: string) => `
  float back = max(0.0, 0.32 - body.x);
  float wave = aBeat.x - back * 2.6;
  body.y += aBeat.y * ${reach} * back * back * sin(wave);
  turned.x += aBeat.y * ${reach} * 2.0 * back * sin(wave);
  body.y += aFlap * sin(aBeat.x * 0.5 + 1.0);`;

export const DISTANT_ANIMALS: Record<DistantAnimalId, DistantAnimal> = {
  humpback: {
    build: buildHumpback,
    motion: tailBeat('0.2'),
    skin: `
      // Folds from the chin to the navel.
      float fold = smoothstep(-0.05, -0.075, vBody.y) * smoothstep(0.0, 0.1, vBody.x)
        * (1.0 - step(0.001, vFlap));
      color *= 1.0 - 0.3 * fold * smoothstep(0.2, 0.9, sin(vBody.y * 420.0 + vBody.x * 40.0));`,
    beat: 1.15,
  },
  'sperm-whale': { build: buildSpermWhale, motion: tailBeat('0.18'), beat: 1.0 },
  dolphin: { build: buildDolphin, motion: tailBeat('0.3'), beat: 5.2 },
  manta: {
    build: buildManta,
    motion: `
      float out_ = abs(body.z);
      float wave = aBeat.x - out_ * 2.4;
      float lift = aBeat.y * (0.62 * sin(wave) + 0.12);
      body.y += lift * pow(out_, 1.6);
      turned.z -= sign(body.z) * lift * 1.6 * pow(out_, 0.6);`,
    beat: 1.7,
  },
  jellyfish: {
    build: buildJellyfish,
    motion: `
      // The bell closes quickly and opens slowly. The arms trail behind it.
      float beat = sin(aBeat.x + 0.5 * sin(aBeat.x));
      float low = clamp((0.2 - body.y) * 3.0, 0.0, 1.0);
      body.xz *= 1.0 - aFlap * aBeat.y * 0.2 * low * beat;
      body.y += aFlap * aBeat.y * 0.03 * low * beat;
      float down = max(0.0, 0.02 - body.y) * (1.0 - aFlap);
      body.x += down * 0.22 * sin(aBeat.x * 0.7 - down * 7.0 + position.z * 9.0);
      body.z += down * 0.18 * sin(aBeat.x * 0.6 - down * 6.0 + position.x * 9.0);`,
    skin: `
      // Light shines through the middle and gathers along the edge.
      float edge = 1.0 - abs(normalize(vNormal).z);
      through = mix(0.62, 0.12, smoothstep(0.25, 0.95, edge));`,
    beat: 1.5,
    glow: 0.85,
  },
};
