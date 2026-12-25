import * as THREE from 'three';
import type { Fish3DModel } from './fish3DModel';
import { createBodyPaint } from './realistic/bodyPaint';
import { buildEyePair, buildFins, mergeParts, type FinShape } from './realistic/fishGeometry';
import {
  createEyeMaterial,
  createFinMaterial,
  createSkinMaterial,
  type Motion,
  type SwimUniforms,
} from './realistic/fishMaterials';
import { clamp01, drawFin, noise, smooth, toTexture } from './realistic/fishTextures';
import { pictureSize } from './realistic/fishDetail';
import { createGlance } from './realistic/glance';
import { createRingedBody } from './realistic/ringedBody';

/** The head ends here, as a share of the body's length. */
const NECK = 0.27;
const {
  ringAt,
  sliceAt,
  build: buildBody,
} = createRingedBody({
  spine: [
    [1.92, 0.3, 0.062],
    [1.7, 0.37, 0.046],
    [1.42, 0.46, 0.052],
    [1.2, 0.56, 0.1],
    [1.0, 0.62, 0.13],
    [0.8, 0.56, 0.095],
    [0.62, 0.42, 0.095],
    [0.42, 0.33, 0.14],
    [0.14, 0.32, 0.215],
    [-0.16, 0.26, 0.23],
    [-0.44, 0.1, 0.18],
    [-0.68, -0.12, 0.115],
    [-0.9, -0.36, 0.088],
    [-1.16, -0.56, 0.072],
    [-1.46, -0.66, 0.058],
    [-1.76, -0.64, 0.044],
    [-1.98, -0.5, 0.03],
    [-2.06, -0.32, 0.016],
  ],
  rings: 46,
  neck: NECK,
  throat: 0.235,
});

const FINS: FinShape[] = [
  // The fin on its back that drives it, almost too clear to see
  {
    root: [
      [-0.46, 0.27],
      [-0.62, 0.08],
      [-0.78, -0.12],
    ],
    edge: [
      [-0.52, 0.56],
      [-0.76, 0.48],
      [-0.98, 0.24],
      [-1.02, 0.02],
    ],
  },
  // Side fins, behind the cheeks
  {
    root: [
      [0.72, 0.56],
      [0.66, 0.48],
      [0.62, 0.38],
    ],
    edge: [
      [0.6, 0.72],
      [0.48, 0.68],
      [0.42, 0.54],
      [0.46, 0.4],
    ],
    pairAt: 0.09,
  },
];

/** Where a leaf grows, which way it points (0 is up, positive to the tail), its length, and how far out. */
type Leaf = [share: number, turn: number, length: number, splay: number];

const LEAVES: Leaf[] = [
  // On its brow and under the chin
  [0.215, 0.35, 0.52, 0.1],
  [0.16, 2.7, 0.3, 0.12],
  // Neck and back
  [0.335, 0.15, 0.66, 0.24],
  [0.44, 0.5, 0.92, 0.3],
  [0.535, 0.75, 0.8, 0.26],
  // Belly
  [0.4, 2.85, 0.72, 0.28],
  [0.52, 2.5, 0.94, 0.3],
  // Along the tail
  [0.645, 0.7, 0.66, 0.16],
  [0.675, 2.75, 0.7, 0.18],
  [0.765, 0.35, 0.62, 0.14],
  [0.8, 2.9, 0.62, 0.15],
  [0.885, 0.2, 0.52, 0.1],
  [0.91, 2.5, 0.46, 0.1],
  [0.985, 1.2, 0.42, 0.05],
];

// It glides like a drifting plant: only its leaves and the tail give with the water.
const SEA_DRAGON_MOTION: Motion = {
  key: 'sea-dragon',
  glsl: /* glsl */ `
// Where a leaf grows (x, y), how far out on it a point is, and a number of its own.
attribute vec4 aLeaf;

float spineShare(float x) {
  return 0.0;
}

float tailTurn(float x) {
  float back = clamp((-0.4 - x) / 1.6, 0.0, 1.0);
  return back * back * (0.1 + uSwim.y * 0.16) * sin(uSwim.w * 0.24);
}

vec2 turned(vec2 arm, float angle) {
  return vec2(arm.x * cos(angle) - arm.y * sin(angle), arm.x * sin(angle) + arm.y * cos(angle));
}

vec3 bendPoint(vec3 p) {
  if (aLeaf.z > 0.0) {
    float late = aLeaf.z * 1.7;
    float sway = 0.15 * sin(uSwim.w * 0.42 + aLeaf.w - late)
      + 0.07 * sin(uSwim.w * 0.97 + aLeaf.w * 1.9 - late * 1.5) + 0.16 * uSwim.y * aLeaf.z;
    // The water it swims through lays the leaves back.
    p.xy = aLeaf.xy + turned(p.xy - aLeaf.xy, sway * aLeaf.z * sign(p.y - aLeaf.y));
    p.z += aLeaf.z * aLeaf.z * 0.13 * sin(uSwim.w * 0.53 + aLeaf.w * 2.3 - late);
  }
  float anchor = aLeaf.z > 0.0 ? aLeaf.x : p.x;
  p.xy = vec2(-0.4, 0.1) + turned(p.xy - vec2(-0.4, 0.1), tailTurn(anchor));
  // The whole animal rocks a little, and looks up and down with its long snout.
  p.xy = turned(p.xy, 0.035 * sin(uSwim.x * 0.5));
  p.y += 0.05 * uSwim.y * sin(uSwim.x);
  p.z -= uSwim.z * 0.16 * (p.x - 0.3) * (p.x - 0.3);
  return p;
}

vec3 bendNormal(vec3 n, vec3 p) {
  return n;
}
`,
};

/** Two flat leaves at one place, one to each side. The picture on them gives them their outline. */
function buildLeaf([share, turn, length, splay]: Leaf, index: number) {
  const { center, along, radius } = sliceAt(share);
  const points: number[] = [];
  const uvs: number[] = [];
  const leaf: number[] = [];
  const moves: number[] = [];
  const looks: number[] = [];
  const indices: number[] = [];
  const direction = new THREE.Vector2(-Math.sin(turn), Math.cos(turn));
  const isUp = direction.y > 0 ? 1 : -1;
  // It starts inside the skin.
  const root = new THREE.Vector2(
    center.x + along.y * radius * 0.7 * isUp,
    center.y - along.x * radius * 0.7 * isUp,
  );
  const [columns, rows] = [4, 10];
  for (const side of [1, -1]) {
    const first = points.length / 3;
    const size = length * (side > 0 ? 1 : 0.88);
    for (let i = 0; i <= rows; i += 1) {
      const out = i / rows;
      // Leaves hang over towards their tips.
      const bend = direction
        .clone()
        .rotateAround(new THREE.Vector2(), isUp * (0.28 * out * out + side * 0.12));
      for (let j = 0; j <= columns; j += 1) {
        const across = j / columns - 0.5;
        const wide = across * size * 0.74;
        points.push(
          root.x + bend.x * size * out - bend.y * wide,
          root.y + bend.y * size * out + bend.x * wide,
          side * (splay * out ** 0.8 + 0.02) + 0.09 * size * Math.sin(across * 5 + out * 4),
        );
        uvs.push(j / columns, out);
        leaf.push(root.x, root.y, Math.max(0.001, out), index * 1.3 + side * 0.5);
        moves.push(0, 0, 0, 0);
        looks.push(0, 0, 0);
        if (i === rows || j === columns) continue;
        const a = first + i * (columns + 1) + j;
        const b = a + columns + 1;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('aLeaf', new THREE.Float32BufferAttribute(leaf, 4));
  geometry.setAttribute('aFin', new THREE.Float32BufferAttribute(moves, 4));
  geometry.setAttribute('aFinLook', new THREE.Float32BufferAttribute(looks, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** A part that is not a leaf. */
function plain(geometry: THREE.BufferGeometry) {
  const { count } = geometry.getAttribute('position');
  geometry.setAttribute('aLeaf', new THREE.BufferAttribute(new Float32Array(count * 4), 4));
  return geometry;
}

/** A stalk with leaflets on both sides, as on the weeds it hides in. */
function drawLeaf() {
  const size = pictureSize(256);
  const data = new Uint8Array(size * size * 4);
  // Where each leaflet starts, which way it points, its length and half its width.
  const leaflets: [x: number, y: number, turn: number, length: number, width: number][] = [
    [0, 0.26, -0.95, 0.36, 0.062],
    [0.01, 0.36, 0.9, 0.4, 0.068],
    [0, 0.5, -0.72, 0.4, 0.07],
    [0.01, 0.6, 0.66, 0.34, 0.064],
    [0, 0.62, -0.08, 0.37, 0.078],
  ];
  for (let py = 0; py < size; py += 1) {
    const y = (py + 0.5) / size;
    for (let px = 0; px < size; px += 1) {
      const x = ((px + 0.5) / size - 0.5) * 0.98;
      const curve = 0.02 * Math.sin(y * 6);
      const stalk = 1 - smooth(0.017, 0.027, Math.abs(x - curve) + Math.max(0, y - 0.72));
      let solid = stalk;
      let dark = 0.72 + 0.1 * stalk;
      for (const [fromX, fromY, turn, length, width] of leaflets) {
        const [dx, dy] = [x - fromX, y - fromY];
        const out = (dx * Math.sin(turn) + dy * Math.cos(turn)) / length;
        if (out < 0 || out > 1) continue;
        const aside = dx * Math.cos(turn) - dy * Math.sin(turn);
        // Widest near its end, with an uneven rim.
        const rim =
          width *
          Math.sqrt(Math.sin(Math.PI * out ** 1.35)) *
          (1 + 0.13 * Math.sin(out * 26 + turn * 9));
        const inside = 1 - smooth(rim - 0.012, rim, Math.abs(aside));
        if (inside <= solid) continue;
        solid = inside;
        const vein = 1 - smooth(0.004, 0.012, Math.abs(aside));
        const veins = 0.5 + 0.5 * Math.sin(out * 60 - Math.abs(aside) * 190);
        dark = 0.7 + 0.3 * out - 0.24 * vein - 0.1 * veins - 0.32 * smooth(0.86, 1, out);
      }
      const i = (py * size + px) * 4;
      data[i] = Math.round(clamp01(dark) * 255);
      data[i + 1] = Math.round(clamp01(solid * 0.97) * 255);
      data[i + 3] = 255;
    }
  }
  return toTexture(data, size, size);
}

/** Pale bars with dark edges between bony rings. It runs from the tail to the snout. */
function drawSkin() {
  const width = pictureSize(1024);
  const height = pictureSize(256);
  const data = new Uint8Array(width * height * 4);
  for (let py = 0; py < height; py += 1) {
    const y = (py + 0.5) / height;
    for (let px = 0; px < width; px += 1) {
      const x = (px + 0.5) / width;
      const share = 1 - x;
      const body = smooth(NECK, NECK + 0.05, share);
      const ring = ringAt(share);
      const wave = Math.sin(share * 92 + Math.sin(y * 4) * 0.7);
      const bar = body * smooth(0.62, 0.8, wave) * (1 - smooth(0.62, 0.8, y));
      const border = body * smooth(0.35, 0.6, wave) * (1 - bar) * (1 - smooth(0.62, 0.8, y));
      let dark = 0.96 - 0.3 * (1 - smooth(0.02, 0.5, y));
      dark *= 1 - 0.3 * body * (1 - ring);
      dark *= 1 - 0.42 * border;
      // Lines from the eye, freckles on the snout, and its tip.
      const eye = Math.hypot((y - 0.4) * 0.16, share - 0.188);
      const spokes = Math.sin(Math.atan2((y - 0.4) * 0.9, (share - 0.188) * 6) * 8);
      dark *= 1 - 0.34 * (1 - smooth(0.03, 0.08, eye)) * smooth(0.1, 0.8, spokes);
      const freckle = smooth(0.78, 0.9, noise(Math.floor(share * 210), Math.floor(y * 15)));
      dark *= 1 - 0.28 * freckle * (1 - smooth(0.13, 0.17, share));
      dark *= 1 - 0.45 * (1 - smooth(0.004, 0.012, share));

      const pale = Math.max(0.5 * smooth(0.5, 0.95, y), 0.82 * bar, 0.14 * ring * body);
      const i = (py * width + px) * 4;
      data[i] = Math.round(clamp01(dark) * 255);
      data[i + 1] = Math.round(clamp01(pale) * 255);
      data[i + 2] = Math.round(clamp01(1 - body * (1 - ring) * 0.5) * 255);
      // The back and the tail take some of the color of the leaves.
      data[i + 3] = Math.round(
        clamp01(0.5 * body * (1 - smooth(0.05, 0.45, y)) + 0.45 * smooth(0.6, 0.95, share)) * 255,
      );
    }
  }
  return toTexture(data, width, height);
}

function makeParts() {
  return {
    body: plain(buildBody()),
    fins: plain(buildFins(FINS)),
    leaves: mergeParts(LEAVES.map(buildLeaf)),
    eyes: plain(buildEyePair(1.05, 0.655, 0.098, 0.064)),
    skin: drawSkin(),
    fin: drawFin(18, 0, 0.62),
    leaf: drawLeaf(),
  };
}

// The same for every sea dragon, so they are made once and kept while the page is open.
let sharedParts: ReturnType<typeof makeParts> | null = null;

/** A leafy sea dragon: a cousin of the seahorse that looks like drifting weed. Forward is +X. */
export function createSeaDragon3DModel(): Fish3DModel {
  const parts = (sharedParts ??= makeParts());
  const paint = createBodyPaint('rings');
  const swim: SwimUniforms = {
    uSwim: { value: new THREE.Vector4() },
    // Only the last one is used here: how far the fins flutter.
    uSpine: { value: new THREE.Vector4(0, 1, 0, 0.1) },
    uGaze: { value: new THREE.Vector2() },
  };
  const bodyColor = new THREE.Color('#d9a63a');
  const leafColor = new THREE.Color('#8fae3c');

  const skinMaterial = createSkinMaterial(
    swim,
    { uSkin: { value: parts.skin }, uAccent: { value: leafColor }, uPaint: paint.uPaint },
    SEA_DRAGON_MOTION,
  );
  skinMaterial.color = bodyColor;
  const createThin = (texture: THREE.Texture, rootMix: number) => {
    const material = createFinMaterial(
      swim,
      { uFin: { value: texture }, uBody: { value: bodyColor }, uRootMix: { value: rootMix } },
      SEA_DRAGON_MOTION,
    );
    material.color = leafColor;
    return material;
  };
  const finMaterial = createThin(parts.fin, 0.8);
  const leafMaterial = createThin(parts.leaf, 0.85);
  const eyeMaterial = createEyeMaterial(swim, new THREE.Color('#e0b04a'), SEA_DRAGON_MOTION);

  const group = new THREE.Group();
  const body = new THREE.Mesh(parts.body, skinMaterial);
  body.name = 'fish-paintable-body';
  const eyes = new THREE.Mesh(parts.eyes, eyeMaterial);
  eyes.name = 'fish-eyes';
  const leaves = new THREE.Mesh(parts.leaves, leafMaterial);
  leaves.name = 'fish-fins';
  const fins = new THREE.Mesh(parts.fins, finMaterial);
  fins.name = 'fish-fins';
  group.add(body, eyes, leaves, fins);
  group.rotation.y = -0.18;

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
    setFinColor: (color) => leafColor.set(color),
    dispose: () => {
      paint.dispose();
      skinMaterial.dispose();
      finMaterial.dispose();
      leafMaterial.dispose();
      eyeMaterial.dispose();
    },
  };
}
