import * as THREE from 'three';
import type { Fish3DModel } from './fish3DModel';
import { createBodyPaint } from './realistic/bodyPaint';
import { buildBody, buildEyes, mergeParts, type BodyShape } from './realistic/fishGeometry';
import {
  createEyeMaterial,
  createSkinMaterial,
  type Motion,
  type SwimUniforms,
} from './realistic/fishMaterials';
import { clamp01, noise, smooth, toTexture } from './realistic/fishTextures';
import { pictureSize } from './realistic/fishDetail';
import { createGlance } from './realistic/glance';

/** A green sea turtle: a domed shell of plates, and wings for front legs. Forward is +X. */
const SHELL: BodyShape = {
  halfLength: 1.12,
  paintLayout: 'sphere',
  sections: [
    [-1, 0.05, 0.05, 0.1],
    [-0.8, 0.16, 0.1, 0.34],
    [-0.4, 0.37, 0.17, 0.68],
    [0, 0.47, 0.21, 0.85],
    [0.4, 0.42, 0.21, 0.85],
    [0.75, 0.28, 0.17, 0.66],
    [1, 0.16, 0.12, 0.42],
  ],
};

const HEAD: BodyShape = {
  halfLength: 0.56,
  paintLayout: 'sphere',
  sections: [
    [-1, 0.16, 0.14, 0.22],
    [-0.55, 0.15, 0.14, 0.19],
    [-0.15, 0.24, 0.18, 0.25],
    [0.25, 0.29, 0.21, 0.27],
    [0.65, 0.22, 0.19, 0.2],
    [0.88, 0.15, 0.16, 0.13],
    [1, 0.1, 0.17, 0.09],
  ],
};
const HEAD_AT = [1.44, 0.08] as const;

type Flipper = {
  /** From the shoulder to the tip, as x and the distance from the middle. */
  leading: [number, number][];
  trailing: [number, number][];
  thickness: number;
  height: number;
  /** How far it swings. */
  swing: number;
};

const FLIPPERS: Flipper[] = [
  {
    leading: [
      [0.74, 0.42],
      [0.95, 0.85],
      [0.74, 1.3],
      [0.2, 1.72],
      [-0.28, 1.95],
    ],
    trailing: [
      [0.28, 0.5],
      [0.42, 0.88],
      [0.25, 1.18],
      [-0.06, 1.55],
      [-0.28, 1.95],
    ],
    thickness: 0.085,
    height: -0.02,
    swing: 1,
  },
  {
    leading: [
      [-0.62, 0.38],
      [-0.9, 0.62],
      [-1.2, 0.8],
      [-1.5, 0.84],
    ],
    trailing: [
      [-0.85, 0.18],
      [-1.08, 0.36],
      [-1.35, 0.52],
      [-1.5, 0.84],
    ],
    thickness: 0.055,
    height: -0.04,
    swing: 0.34,
  },
];

// Front flippers beat like wings, and their tips follow late.
const TURTLE_MOTION: Motion = {
  key: 'turtle',
  glsl: /* glsl */ `
// Side of a flipper (0 elsewhere), how far out a point is, how far it swings, and its hinge.
attribute vec4 aLimb;

float flipperTurn() {
  return aLimb.z * ((0.07 + 0.52 * uSwim.y) * sin(uSwim.x - aLimb.y * 1.1) - 0.1);
}

vec3 bendPoint(vec3 p) {
  if (aLimb.x != 0.0) {
    float turn = flipperTurn();
    float reach = p.z * aLimb.x - aLimb.w;
    float back = cos(uSwim.x - 0.4) * uSwim.y;
    p.x += aLimb.z * aLimb.y * aLimb.y * 0.24 * back;
    p.z = aLimb.x * (aLimb.w + reach * cos(turn) - p.y * sin(turn));
    p.y = p.y * cos(turn) + reach * sin(turn);
  }
  // Every beat lifts the body a little.
  p.y -= 0.07 * uSwim.y * sin(uSwim.x - 0.7);
  return p;
}

vec3 bendNormal(vec3 n, vec3 p) {
  if (aLimb.x == 0.0) return n;
  float turn = flipperTurn();
  float across = n.z * aLimb.x;
  return vec3(n.x, n.y * cos(turn) + across * sin(turn),
    aLimb.x * (across * cos(turn) - n.y * sin(turn)));
}
`,
};

const curve = (points: [number, number][]) =>
  new THREE.CatmullRomCurve3(
    points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'centripetal',
  );

function buildFlipper(shape: Flipper, side: number) {
  const across = 20;
  const along = 22;
  const leading = curve(shape.leading);
  const trailing = curve(shape.trailing);
  const points: number[] = [];
  const uvs: number[] = [];
  const skin: number[] = [];
  const limb: number[] = [];
  const indices: number[] = [];
  const hinge = shape.leading[0][1];
  for (let i = 0; i <= along; i += 1) {
    const reach = i / along;
    const from = leading.getPoint(reach);
    const to = trailing.getPoint(reach);
    for (let j = 0; j <= across; j += 1) {
      const angle = (j / across) * Math.PI * 2;
      // Thick in front and thin behind, like a wing.
      const chord = (1 - Math.cos(angle)) / 2;
      const thick = shape.thickness * (1 - reach * 0.75) * (1 - chord * 0.55);
      const point = from.clone().lerp(to, chord);
      const y = shape.height + Math.sin(angle) * thick * (reach === 1 ? 0 : 1);
      points.push(point.x, y, side * point.z);
      uvs.push(chord, reach);
      skin.push(0.08 + chord * 0.34, 0.06 + reach * 0.88);
      limb.push(side, reach, shape.swing, hinge);
      if (i === along || j === across) continue;
      const a = i * (across + 1) + j;
      const b = a + across + 1;
      if (side > 0) indices.push(a, b, a + 1, b, b + 1, a + 1);
      else indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('aSkin', new THREE.Float32BufferAttribute(skin, 2));
  geometry.setAttribute('aLimb', new THREE.Float32BufferAttribute(limb, 4));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** A part that does not swing. */
function still(geometry: THREE.BufferGeometry) {
  const { count } = geometry.getAttribute('position');
  geometry.setAttribute('aLimb', new THREE.BufferAttribute(new Float32Array(count * 4), 4));
  return geometry;
}

type Plate = { x: number; across: number };

/** How far a point is from the seam of its plate, and which plate that is. */
function nearestPlate(plates: Plate[], x: number, across: number) {
  let first = Infinity;
  let second = Infinity;
  let index = 0;
  for (let i = 0; i < plates.length; i += 1) {
    const reach = Math.hypot(x - plates[i].x, across - plates[i].across);
    if (reach < first) {
      second = first;
      first = reach;
      index = i;
    } else if (reach < second) second = reach;
  }
  return { seam: second - first, index };
}

/** Five plates along the back, four on each side, and a row around the rim. */
function drawShell() {
  const width = pictureSize(640);
  const height = pictureSize(320);
  const data = new Uint8Array(width * height * 4);
  const plates: Plate[] = [];
  for (let i = 0; i < 5; i += 1) plates.push({ x: -0.82 + i * 0.41, across: 0 });
  for (let i = 0; i < 4; i += 1) plates.push({ x: -0.6 + i * 0.41, across: 0.47 });
  const { halfLength } = SHELL;
  for (let py = 0; py < height; py += 1) {
    const y = (py + 0.5) / height;
    const out = Math.sin(y * Math.PI);
    const onBack = 1 - smooth(0.47, 0.53, y);
    for (let px = 0; px < width; px += 1) {
      const x = (((px + 0.5) / width) * 2 - 1) * halfLength;
      // The far side mirrors this one, so plates on the middle line are whole.
      const plate = nearestPlate(plates, x, out * 0.85);
      const rim = smooth(0.862, 0.872, out);
      const rimPlate = (x / 0.2) % 1;
      const rimSeam = Math.min(Math.abs(rimPlate), 1 - Math.abs(rimPlate)) * 0.2;
      const seam = Math.min(
        rim > 0.5 ? rimSeam : plate.seam,
        Math.abs(out - 0.867) * (y < 0.5 ? 0.9 : 1),
      );
      const groove = 1 - smooth(0.006, 0.026, seam);
      // Streaks fan out from the rear edge of every plate.
      const center = plates[plate.index];
      const angle = Math.atan2(out * 0.85 - center.across, x - center.x + 0.24);
      const reach = Math.hypot(out * 0.85 - center.across, x - center.x + 0.24);
      const fan = Math.sin(angle * 17 + noise(plate.index, 3) * 6 + Math.sin(reach * 11) * 0.7);
      const streak = smooth(0.1, 0.9, fan) * smooth(0.04, 0.16, reach) * (1 - rim);

      const bottom = 1 - onBack;
      const belly = nearestPlate(
        [-0.75, -0.3, 0.15, 0.6].map((place) => ({ x: place, across: 0.3 })),
        x,
        out * 0.85,
      );
      const bellySeam = 1 - smooth(0.004, 0.02, belly.seam);

      const shade = 0.46 + 0.16 * noise(plate.index, 5) * (1 - rim) + 0.16 * smooth(0, 0.18, seam);
      const top = (shade + 0.3 * streak) * (1 - 0.42 * groove);
      const i = (py * width + px) * 4;
      data[i] = Math.round(clamp01(top * onBack + (0.95 - 0.2 * bellySeam) * bottom) * 255);
      data[i + 1] = Math.round(
        clamp01((0.07 * streak + 0.18 * groove) * onBack + 0.62 * bottom) * 255,
      );
      data[i + 2] = Math.round(clamp01(1 - groove * 0.9) * 255);
      data[i + 3] = Math.round(clamp01(0.3 * streak * onBack) * 255);
    }
  }
  return toTexture(data, width, height);
}

/** Dark plates with pale skin between them, as on the head and the flippers of a sea turtle. */
function drawTurtleSkin() {
  const size = pictureSize(384);
  const cells = 15;
  const data = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py += 1) {
    const y = (py + 0.5) / size;
    for (let px = 0; px < size; px += 1) {
      const x = (px + 0.5) / size;
      const cellX = Math.floor(x * cells);
      const cellY = Math.floor(y * cells);
      let first = Infinity;
      let second = Infinity;
      let tint = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const cx = cellX + dx;
          const cy = cellY + dy;
          const reach = Math.hypot(
            x * cells - cx - 0.5 - (noise(cx, cy) - 0.5) * 0.7,
            y * cells - cy - 0.5 - (noise(cy, cx + 9) - 0.5) * 0.7,
          );
          if (reach < first) {
            second = first;
            first = reach;
            tint = noise(cx + 4, cy + 2);
          } else if (reach < second) second = reach;
        }
      }
      const plate = smooth(0.06, 0.24, second - first);
      const i = (py * size + px) * 4;
      data[i] = Math.round((1 - plate * (0.52 + tint * 0.16)) * 255);
      data[i + 1] = Math.round((1 - plate) * 0.36 * 255);
      data[i + 2] = Math.round(plate * 255);
    }
  }
  return toTexture(data, size, size);
}

function makeParts() {
  const head = still(buildBody(HEAD)).translate(HEAD_AT[0], HEAD_AT[1], 0);
  const eyes = still(buildEyes(HEAD, 0.46, 0.08, 0.082)).translate(HEAD_AT[0], HEAD_AT[1], 0);
  return {
    shell: still(buildBody(SHELL)),
    limbs: mergeParts([
      head,
      ...FLIPPERS.flatMap((shape) => [buildFlipper(shape, 1), buildFlipper(shape, -1)]),
    ]),
    eyes,
    shellSkin: drawShell(),
    limbSkin: drawTurtleSkin(),
  };
}

// The same for every turtle, so they are made once and kept while the page is open.
let sharedParts: ReturnType<typeof makeParts> | null = null;

export function createTurtle3DModel(): Fish3DModel {
  const parts = (sharedParts ??= makeParts());
  const paint = createBodyPaint('around');
  const swim: SwimUniforms = {
    uSwim: { value: new THREE.Vector4() },
    uSpine: { value: new THREE.Vector4() },
    uGaze: { value: new THREE.Vector2() },
  };
  const bodyColor = new THREE.Color('#96591f');
  const finColor = new THREE.Color('#8ba653');

  const shellMaterial = createSkinMaterial(
    swim,
    { uSkin: { value: parts.shellSkin }, uAccent: { value: finColor }, uPaint: paint.uPaint },
    TURTLE_MOTION,
  );
  shellMaterial.color = bodyColor;
  const limbMaterial = createSkinMaterial(
    swim,
    {
      uSkin: { value: parts.limbSkin },
      uAccent: { value: bodyColor },
      uPaint: { value: paint.blank },
    },
    TURTLE_MOTION,
  );
  limbMaterial.color = finColor;
  const eyeMaterial = createEyeMaterial(swim, new THREE.Color('#3a2a16'), TURTLE_MOTION);

  const group = new THREE.Group();
  const body = new THREE.Mesh(parts.shell, shellMaterial);
  body.name = 'fish-paintable-body';
  const limbs = new THREE.Mesh(parts.limbs, limbMaterial);
  limbs.name = 'fish-fins';
  const eyes = new THREE.Mesh(parts.eyes, eyeMaterial);
  eyes.name = 'fish-eyes';
  group.add(body, limbs, eyes);
  // Seen from a little above, so the shell shows.
  group.rotation.set(0.42, -0.42, 0);

  const glance = createGlance(swim.uGaze.value);

  return {
    group,
    body,
    ...paint.model,
    swim: ({ phase, effort, curl, finPhase }) => {
      swim.uSwim.value.set(phase, effort, curl, finPhase);
      glance(finPhase);
    },
    setBodyColor: (color) => bodyColor.set(color),
    setFinColor: (color) => finColor.set(color),
    dispose: () => {
      paint.dispose();
      shellMaterial.dispose();
      limbMaterial.dispose();
      eyeMaterial.dispose();
    },
  };
}
