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
import { createGlance } from './realistic/glance';

/** The middle of the body from the snout to the tip of the tail: x, y, and half its depth. */
const SPINE: [x: number, y: number, radius: number][] = [
  [0.94, 0.95, 0.07],
  [0.78, 1.0, 0.06],
  [0.58, 1.07, 0.075],
  [0.34, 1.2, 0.2],
  [0.06, 1.24, 0.235],
  [-0.17, 1.02, 0.195],
  [-0.2, 0.7, 0.2],
  [-0.1, 0.36, 0.27],
  [0.02, 0.02, 0.36],
  [0.02, -0.32, 0.35],
  [-0.1, -0.64, 0.23],
  [-0.24, -0.94, 0.16],
  [-0.28, -1.24, 0.125],
  [-0.14, -1.52, 0.1],
  [0.12, -1.6, 0.08],
  [0.3, -1.44, 0.065],
  [0.24, -1.24, 0.052],
  [0.08, -1.24, 0.042],
  [0.06, -1.36, 0.03],
  [0.14, -1.38, 0.02],
];
/** Distance between two of the bony rings, as a share of the body's length. */
const RINGS = 44;
/** The body has rings from here on; the head is smooth. */
const NECK = 0.25;

const FINS: FinShape[] = [
  // Back
  {
    root: [
      [-0.27, 0.16],
      [-0.32, -0.08],
      [-0.31, -0.36],
    ],
    edge: [
      [-0.6, 0.38],
      [-0.78, 0.24],
      [-0.86, 0],
      [-0.82, -0.26],
      [-0.64, -0.44],
    ],
    bow: 0.05,
  },
  // Side fins, behind the cheeks
  {
    root: [
      [-0.12, 1.08],
      [-0.16, 1],
      [-0.18, 0.92],
    ],
    edge: [
      [-0.28, 1.2],
      [-0.4, 1.17],
      [-0.47, 1.04],
      [-0.45, 0.9],
      [-0.33, 0.82],
    ],
    pairAt: 0.17,
  },
];

// It stands still in the water: only the tail curls and the fins flutter.
const SEAHORSE_MOTION: Motion = {
  key: 'seahorse',
  glsl: /* glsl */ `
float spineShare(float x) {
  return 0.0;
}

float tailTurn(float y) {
  float low = clamp((-0.3 - y) / 1.3, 0.0, 1.0);
  return low * low * uSwim.y * (0.26 * sin(uSwim.w * 0.22) + 0.12);
}

vec3 bendPoint(vec3 p) {
  float turn = tailTurn(p.y);
  vec2 arm = p.xy - vec2(0.0, -0.3);
  p.xy = vec2(0.0, -0.3) + vec2(arm.x * cos(turn) - arm.y * sin(turn),
    arm.x * sin(turn) + arm.y * cos(turn));
  p.y += 0.04 * uSwim.y * sin(uSwim.x);
  return p;
}

vec3 bendNormal(vec3 n, vec3 p) {
  float turn = tailTurn(p.y);
  return vec3(n.x * cos(turn) - n.y * sin(turn), n.x * sin(turn) + n.y * cos(turn), n.z);
}
`,
};

const path = new THREE.CatmullRomCurve3(
  SPINE.map(([x, y]) => new THREE.Vector3(x, y, 0)),
  false,
  'centripetal',
);
path.arcLengthDivisions = 400;

/** How far a bony ring stands out at this place, from 0 to 1. */
const ringAt = (share: number) =>
  smooth(NECK, NECK + 0.05, share) * (0.5 + 0.5 * Math.cos(share * RINGS * Math.PI * 2)) ** 2;

type Slice = { center: THREE.Vector3; along: THREE.Vector3; radius: number; share: number };

/** The body cut across at this place, from the snout (0) to the tail (1). */
export function seahorseSlice(share: number): Slice {
  const t = path.getUtoTmapping(share, 0);
  const place = t * (SPINE.length - 1);
  const index = Math.min(SPINE.length - 2, Math.floor(place));
  const step = place - index;
  const radius = THREE.MathUtils.lerp(
    SPINE[index][2],
    SPINE[index + 1][2],
    (smooth(0, 1, step) + step) / 2,
  );
  const ends = Math.sqrt(clamp01(share / 0.006)) * Math.sqrt(clamp01((1 - share) / 0.01));
  return { center: path.getPoint(t), along: path.getTangent(t), radius: radius * ends, share };
}

/** A point of the skin. Angle 0 is the back. */
export function seahorseSurface(slice: Slice, angle: number, target: THREE.Vector3) {
  const { center, along, radius, share } = slice;
  // The rings are not round: they have edges, with a knob on each.
  const around = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
  const knob = [0.62, 1.55, 2.5].reduce(
    (most, corner) => Math.max(most, Math.exp(-(((around - corner) / 0.24) ** 2))),
    0,
  );
  const body = smooth(NECK, NECK + 0.05, share);
  const out = radius * (1 + ringAt(share) * (0.05 + 0.15 * knob) + 0.05 * knob * body);
  // The throat is drawn in, where the head bends down from the neck.
  const throat = Math.exp(-(((share - 0.2) / 0.045) ** 2));
  const up = Math.cos(angle) * out * (Math.cos(angle) < 0 ? 1 - 0.45 * throat : 1);
  return target.set(center.x + along.y * up, center.y - along.x * up, Math.sin(angle) * out * 0.8);
}

function buildSeahorse() {
  const rows = RINGS * 4;
  const around = 30;
  const points: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const skin: number[] = [];
  const indices: number[] = [];
  const point = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const behind = new THREE.Vector3();
  const above = new THREE.Vector3();
  const below = new THREE.Vector3();
  for (let i = 0; i <= rows; i += 1) {
    const share = i / rows;
    const near = THREE.MathUtils.clamp(share, 0.003, 0.996);
    const here = seahorseSlice(share);
    const beside = seahorseSlice(near);
    const next = seahorseSlice(near + 0.0025);
    const last = seahorseSlice(near - 0.0025);
    for (let j = 0; j <= around; j += 1) {
      const angle = (j / around) * Math.PI * 2;
      seahorseSurface(here, angle, point);
      points.push(point.x, point.y, point.z);
      seahorseSurface(next, angle, ahead).sub(seahorseSurface(last, angle, behind));
      seahorseSurface(beside, angle + 0.05, above).sub(
        seahorseSurface(beside, angle - 0.05, below),
      );
      ahead.cross(above).normalize();
      normals.push(ahead.x, ahead.y, ahead.z);
      uvs.push(1 - share, j / around);
      skin.push(1 - share, Math.min(j, around - j) / (around / 2));
      if (i === rows || j === around) continue;
      const a = i * (around + 1) + j;
      const b = a + around + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  body.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  body.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  body.setAttribute('aSkin', new THREE.Float32BufferAttribute(skin, 2));
  body.setIndex(indices);
  return mergeParts([body, ...buildCrown()]);
}

/** The little crown on the head. Every seahorse has one of its own shape. */
function buildCrown() {
  const spikes: [x: number, z: number, height: number, lean: number][] = [
    [0.0, 0, 0.26, 0.15],
    [0.1, 0.07, 0.17, -0.25],
    [0.1, -0.07, 0.17, -0.25],
    [-0.1, 0.07, 0.18, 0.6],
    [-0.1, -0.07, 0.18, 0.6],
  ];
  return spikes.map(([x, z, height, lean]) => {
    const spike = new THREE.ConeGeometry(0.055, height, 8, 1, true);
    spike.translate(0, height / 2, 0);
    spike.rotateX(z * 3);
    spike.rotateZ(lean);
    spike.translate(0.04 + x, 1.42 - Math.abs(x) * 0.2, z);
    const { count } = spike.getAttribute('position');
    // The skin and the paint of the top of the head.
    const head = Float32Array.from({ length: count * 2 }, (_, i) => (i % 2 ? 0.02 : 0.81));
    spike.setAttribute('aSkin', new THREE.BufferAttribute(head, 2));
    spike.setAttribute('uv', new THREE.BufferAttribute(head.slice(), 2));
    return spike;
  });
}

/** Bony rings, a pale belly and fine pale dots. It runs from the tail to the snout. */
function drawSeahorseSkin() {
  const width = 1024;
  const height = 256;
  const data = new Uint8Array(width * height * 4);
  for (let py = 0; py < height; py += 1) {
    const y = (py + 0.5) / height;
    for (let px = 0; px < width; px += 1) {
      const x = (px + 0.5) / width;
      const share = 1 - x;
      const body = smooth(NECK, NECK + 0.05, share);
      const ring = ringAt(share);
      const saddle = 0.5 + 0.5 * Math.sin(share * 38 + Math.sin(y * 5) * 0.8);
      let dark = 0.94 - 0.24 * (1 - smooth(0.05, 0.6, y));
      dark *= 1 - 0.38 * body * (1 - ring) * (1 - smooth(0.75, 1, y) * 0.5);
      dark *= 1 - 0.22 * smooth(0.55, 0.95, saddle) * (1 - smooth(0.4, 0.8, y));
      // Lines that spread from the eye, and the end of the snout.
      const eye = Math.atan2((y - 0.42) * 0.7, (share - 0.155) * 6);
      const byEye = 1 - smooth(0.03, 0.1, Math.hypot((y - 0.42) * 0.16, share - 0.155));
      dark *= 1 - 0.3 * byEye * smooth(0.2, 0.9, Math.sin(eye * 9));
      dark *= 1 - 0.5 * (1 - smooth(0.004, 0.012, share));

      const pale = 0.42 * smooth(0.55, 0.95, y) + 0.12 * ring * body;
      const i = (py * width + px) * 4;
      data[i] = Math.round(clamp01(dark) * 255);
      data[i + 1] = Math.round(clamp01(pale) * 255);
      data[i + 2] = Math.round(clamp01(1 - body * (1 - ring) * 0.5) * 255);
      data[i + 3] = Math.round(clamp01(0.4 * ring * body * (1 - smooth(0.1, 0.5, y))) * 255);
    }
  }
  for (let dot = 0; dot < 150; dot += 1) {
    const x = (0.2 + noise(dot, 1) * 0.76) * width;
    const y = noise(dot, 2) * 0.72 * height;
    const size = (0.0025 + noise(dot, 3) * 0.004) * width;
    for (let py = Math.max(0, Math.floor(y - size * 1.5)); py < y + size * 1.5; py += 1) {
      for (let px = Math.floor(x - size * 1.5); px < x + size * 1.5; px += 1) {
        const reach = Math.hypot(px - x, (py - y) * 0.8) / size;
        const i = (py * width + px) * 4 + 1;
        data[i] = Math.max(data[i], Math.round(0.7 * (1 - smooth(0.6, 1.2, reach)) * 255));
      }
    }
  }
  return toTexture(data, width, height);
}

function makeParts() {
  return {
    body: buildSeahorse(),
    fins: buildFins(FINS),
    eyes: buildEyePair(0.16, 1.25, 0.18, 0.088),
    skin: drawSeahorseSkin(),
    fin: drawFin(16, 0, 0.4),
  };
}

// The same for every seahorse, so they are made once and kept while the page is open.
let sharedParts: ReturnType<typeof makeParts> | null = null;

/** A seahorse that stands upright and looks along +X. */
export function createSeahorse3DModel(): Fish3DModel {
  const parts = (sharedParts ??= makeParts());
  const paint = createBodyPaint('rings');
  const swim: SwimUniforms = {
    uSwim: { value: new THREE.Vector4() },
    // Only the last one is used here: how far the fins flutter.
    uSpine: { value: new THREE.Vector4(0, 1, 0, 0.12) },
    uGaze: { value: new THREE.Vector2() },
  };
  const bodyColor = new THREE.Color('#f2a01e');
  const finColor = new THREE.Color('#ffd98a');

  const skinMaterial = createSkinMaterial(
    swim,
    { uSkin: { value: parts.skin }, uAccent: { value: finColor }, uPaint: paint.uPaint },
    SEAHORSE_MOTION,
  );
  skinMaterial.color = bodyColor;
  const finMaterial = createFinMaterial(
    swim,
    { uFin: { value: parts.fin }, uBody: { value: bodyColor }, uRootMix: { value: 0.5 } },
    SEAHORSE_MOTION,
  );
  finMaterial.color = finColor;
  const eyeMaterial = createEyeMaterial(swim, new THREE.Color('#d9b45a'), SEAHORSE_MOTION);

  const group = new THREE.Group();
  const body = new THREE.Mesh(parts.body, skinMaterial);
  body.name = 'fish-paintable-body';
  const eyes = new THREE.Mesh(parts.eyes, eyeMaterial);
  eyes.name = 'fish-eyes';
  const fins = new THREE.Mesh(parts.fins, finMaterial);
  fins.name = 'fish-fins';
  group.add(body, eyes, fins);
  group.rotation.y = -0.3;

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
      skinMaterial.dispose();
      finMaterial.dispose();
      eyeMaterial.dispose();
    },
  };
}
