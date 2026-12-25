import * as THREE from 'three';
import type { Fish3DModel } from './fish3DModel';
import { createBodyPaint } from './realistic/bodyPaint';
import { buildEyePair, mergeParts } from './realistic/fishGeometry';
import {
  createEyeMaterial,
  createSkinMaterial,
  type Motion,
  type SwimUniforms,
} from './realistic/fishMaterials';
import { clamp01, noise, smooth, toTexture } from './realistic/fishTextures';
import { pictureSize } from './realistic/fishDetail';
import { createGlance } from './realistic/glance';
import { buildSurface } from './realistic/surface';

const ARMS = 8;
const ARM_LENGTH = 2.35;
const EYE = { x: 0.4, y: 0.3, radius: 0.135 };

/** It breathes with its body, and the arms gather and open again with every push. */
const OCTOPUS_MOTION: Motion = {
  key: 'octopus',
  glsl: /* glsl */ `
// How far along its arm a point is, a number of that arm, and how much the body swells here.
attribute vec3 aOcto;

vec3 bendPoint(vec3 p) {
  float reach = aOcto.x;
  float beat = 0.5 + 0.5 * sin(uSwim.x + 0.6 * sin(uSwim.x));
  float late = 0.5 + 0.5 * sin(uSwim.x - reach * 1.5 + 0.6 * sin(uSwim.x - reach * 1.5));
  // The round body fills with water while the arms open.
  float swell = 1.0 + 0.07 * uSwim.y * aOcto.z * (0.5 - beat);
  p.xz *= swell;
  float loose = reach * reach;
  float gather = 0.42 * uSwim.y * late * smoothstep(0.0, 0.5, reach);
  p.xz *= 1.0 - gather;
  p.y -= gather * 0.7 * reach;
  p.y += loose * 0.2 * sin(uSwim.w * 0.7 - reach * 4.6 + aOcto.y * 2.4);
  p.x += loose * (0.2 * sin(uSwim.w * 0.53 - reach * 3.8 + aOcto.y) - 0.6 * uSwim.z);
  p.z += loose * 0.2 * sin(uSwim.w * 0.47 - reach * 4.2 + aOcto.y * 1.7);
  p.y += 0.08 * uSwim.y * sin(uSwim.x - 1.0);
  return p;
}

vec3 bendNormal(vec3 n, vec3 p) {
  return n;
}
`,
};

/** From the top of the body to the skin between the arms: middle (x, y), radius to the front and to the side. */
const RINGS: [x: number, y: number, long: number, wide: number][] = [
  [-0.62, 1.62, 0.02, 0.02],
  [-0.6, 1.56, 0.3, 0.29],
  [-0.53, 1.36, 0.5, 0.49],
  [-0.42, 1.08, 0.6, 0.59],
  [-0.26, 0.78, 0.55, 0.54],
  [-0.07, 0.52, 0.43, 0.42],
  [0.06, 0.3, 0.43, 0.41],
  [0.08, 0.08, 0.45, 0.43],
  [0.05, -0.14, 0.5, 0.5],
  [0.02, -0.32, 0.6, 0.6],
  [0, -0.4, 0.5, 0.5],
  [0, -0.38, 0.02, 0.02],
];

const ringCurve = new THREE.CatmullRomCurve3(
  RINGS.map(([x, y, long]) => new THREE.Vector3(x, y, long)),
  false,
  'catmullrom',
  0.5,
);
const widthCurve = new THREE.CatmullRomCurve3(
  RINGS.map(([, y, , wide]) => new THREE.Vector3(0, y, wide)),
  false,
  'catmullrom',
  0.5,
);

function bodyPoint(across: number, along: number) {
  const angle = across * Math.PI * 2;
  const share = THREE.MathUtils.clamp(along, 0, 1);
  const ring = ringCurve.getPoint(share);
  const wide = Math.max(0.001, widthCurve.getPoint(share).z);
  const front = -Math.cos(angle);
  const side = Math.sin(angle);
  const x = ring.x + front * Math.max(0.001, ring.z);
  let z = side * wide;
  // The eyes stand out of the head.
  const bump = Math.exp(-(((x - EYE.x + 0.06) / 0.17) ** 2) - ((ring.y - EYE.y) / 0.16) ** 2);
  z += Math.sign(z) * 0.1 * bump * smooth(0.08, 0.2, Math.abs(z));
  return {
    point: new THREE.Vector3(x, ring.y, z),
    out: new THREE.Vector3(front, along < 0.2 ? 1 : along > 0.85 ? -1 : 0, side),
  };
}

function buildBody() {
  return buildSurface(72, 60, bodyPoint, {
    uv: (across, along) => [across, 1 - along],
    aSkin: (across, along) => [1 - Math.abs(across * 2 - 1), along],
    aOcto: (_, along) => [0, 0, 1 - smooth(0.35, 0.55, along)],
  });
}

/** One arm: out and down from the head, then up again with a rolled tip. */
function buildArm(index: number) {
  const turn = ((index + 0.5) / ARMS) * Math.PI * 2;
  const forward = new THREE.Vector3(Math.cos(turn), 0, Math.sin(turn));
  const aside = new THREE.Vector3(-Math.sin(turn), 0, Math.cos(turn));
  // No two arms are held alike.
  const lift = (noise(index, 41) - 0.5) * 0.34;
  const roll = 3 + noise(index, 42) * 1.6;
  const length = ARM_LENGTH * (0.9 + noise(index, 43) * 0.2);

  const steps = 160;
  const spine: { point: THREE.Vector3; angle: number }[] = [];
  const point = forward.clone().multiplyScalar(0.34).setY(-0.2);
  for (let i = 0; i <= steps; i += 1) {
    const reach = i / steps;
    const angle = -0.95 + lift + reach * 0.75 + reach ** 4 * roll;
    spine.push({ point: point.clone(), angle });
    point.addScaledVector(forward, (Math.cos(angle) * length) / steps);
    point.y += (Math.sin(angle) * length) / steps;
  }
  const spineAt = (reach: number) => {
    const place = THREE.MathUtils.clamp(reach, 0, 1) * steps;
    const from = Math.min(steps - 1, Math.floor(place));
    const share = place - from;
    return {
      point: spine[from].point.clone().lerp(spine[from + 1].point, share),
      angle: THREE.MathUtils.lerp(spine[from].angle, spine[from + 1].angle, share),
    };
  };

  return buildSurface(
    14,
    44,
    (across, along) => {
      const { point: middle, angle } = spineAt(along);
      const around = across * Math.PI * 2;
      // The underside, with the suckers, is at the start of the circle.
      const under = forward.clone().multiplyScalar(Math.sin(angle)).setY(-Math.cos(angle));
      const out = under.multiplyScalar(Math.cos(around)).addScaledVector(aside, Math.sin(around));
      // Slim at its root, so it grows out of the head instead of sticking to it.
      const grown = 0.35 + 0.65 * smooth(0, 0.17, along);
      const thick = (0.185 * (1 - along) ** 0.85 + 0.018) * grown * Math.min(1, (1 - along) * 24);
      return { point: middle.addScaledVector(out, thick), out };
    },
    {
      uv: (across, along) => [across, along],
      aSkin: (across, along) => [across, along],
      aOcto: (_, along) => [along, index * 1.7, 0],
    },
  );
}

/** Soft clouds of light and dark with small raised dots, as on a real one. */
function drawBody() {
  const width = pictureSize(384);
  const height = pictureSize(384);
  const data = new Uint8Array(width * height * 4);
  for (let py = 0; py < height; py += 1) {
    const y = (py + 0.5) / height;
    for (let px = 0; px < width; px += 1) {
      const x = (px + 0.5) / width;
      const cloud =
        0.5 +
        0.28 * Math.sin(x * 9 + Math.sin(y * 13) * 1.6) +
        0.22 * Math.sin(y * 21 + Math.sin(x * 12) * 1.8);
      const cellX = Math.floor(x * 24);
      const cellY = Math.floor(y * 44);
      const dot =
        1 -
        smooth(
          0.06,
          0.22,
          Math.hypot(
            x * 24 - cellX - 0.5 - (noise(cellX, cellY) - 0.5) * 0.56,
            y * 44 - cellY - 0.5 - (noise(cellY, cellX) - 0.5) * 0.56,
          ),
        );
      const dots = dot * smooth(0.35, 0.9, noise(cellX + 7, cellY + 3));
      const below = smooth(0.66, 0.9, y);
      const i = (py * width + px) * 4;
      data[i] = Math.round(clamp01(0.94 - 0.26 * cloud + 0.1 * dots) * 255);
      data[i + 1] = Math.round(clamp01(0.2 * dots + 0.1 * (1 - cloud)) * 255);
      data[i + 2] = Math.round(clamp01(0.45 + 0.55 * dots) * 255);
      // Runs into the color of the arms.
      data[i + 3] = Math.round(below * 0.55 * 255);
    }
  }
  return toTexture(data, width, height);
}

/** Around an arm and from its root to its tip: two rows of pale suckers underneath. */
function drawArm() {
  const width = pictureSize(128);
  const height = pictureSize(768);
  const pairs = 26;
  const data = new Uint8Array(width * height * 4);
  for (let py = 0; py < height; py += 1) {
    const along = (py + 0.5) / height;
    // Smaller and closer together towards the tip.
    const place = (1 - (1 - along) ** 1.5) * pairs;
    for (let px = 0; px < width; px += 1) {
      const around = (px + 0.5) / width;
      const under = Math.min(around, 1 - around);
      const row = around < 0.5 ? 0 : 0.5;
      const step = ((place + row) % 1) - 0.5;
      const reach = Math.hypot(step * 1.15, (under - 0.085) * 8.5);
      const sucker = 1 - smooth(0.4, 0.48, reach);
      const cup = 1 - smooth(0.14, 0.24, reach);
      const belly = 1 - smooth(0.17, 0.3, under);
      const cloud = 0.5 + 0.5 * Math.sin(along * 34 + Math.sin(around * Math.PI * 2) * 2);
      const i = (py * width + px) * 4;
      data[i] = Math.round(
        clamp01((0.95 - 0.16 * cloud * (1 - belly)) * (1 - 0.4 * cup) * (1 - 0.12 * belly)) * 255,
      );
      data[i + 1] = Math.round(clamp01(0.3 * belly + 0.55 * sucker) * 255);
      data[i + 2] = Math.round(clamp01(0.4 + 0.6 * sucker - 0.5 * cup) * 255);
      data[i + 3] = Math.round((1 - smooth(0.04, 0.5, along)) * 0.5 * 255);
    }
  }
  return toTexture(data, width, height);
}

function makeParts() {
  const eyes = buildEyePair(EYE.x - 0.04, EYE.y + 0.02, 0.355, EYE.radius);
  const { count } = eyes.getAttribute('position');
  eyes.setAttribute('aOcto', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  return {
    body: buildBody(),
    arms: mergeParts(Array.from({ length: ARMS }, (_, index) => buildArm(index))),
    eyes,
    bodySkin: drawBody(),
    armSkin: drawArm(),
  };
}

// The same for every octopus, so they are made once and kept while the page is open.
let sharedParts: ReturnType<typeof makeParts> | null = null;

/** An octopus: a soft round body behind two large eyes, over eight curling arms. Forward is +X. */
export function createOctopus3DModel(): Fish3DModel {
  const parts = (sharedParts ??= makeParts());
  const paint = createBodyPaint('around');
  const swim: SwimUniforms = {
    uSwim: { value: new THREE.Vector4() },
    uSpine: { value: new THREE.Vector4() },
    uGaze: { value: new THREE.Vector2() },
  };
  const bodyColor = new THREE.Color('#e0401a');
  const finColor = new THREE.Color('#f0672f');

  const bodyMaterial = createSkinMaterial(
    swim,
    { uSkin: { value: parts.bodySkin }, uAccent: { value: finColor }, uPaint: paint.uPaint },
    OCTOPUS_MOTION,
  );
  bodyMaterial.color = bodyColor;
  const armMaterial = createSkinMaterial(
    swim,
    {
      uSkin: { value: parts.armSkin },
      uAccent: { value: bodyColor },
      uPaint: { value: paint.blank },
    },
    OCTOPUS_MOTION,
  );
  armMaterial.color = finColor;
  const eyeMaterial = createEyeMaterial(swim, new THREE.Color('#f3cf6b'), OCTOPUS_MOTION);

  const group = new THREE.Group();
  const body = new THREE.Mesh(parts.body, bodyMaterial);
  body.name = 'fish-paintable-body';
  const arms = new THREE.Mesh(parts.arms, armMaterial);
  arms.name = 'fish-fins';
  const eyes = new THREE.Mesh(parts.eyes, eyeMaterial);
  eyes.name = 'fish-eyes';
  group.add(body, arms, eyes);
  group.rotation.set(0.1, -0.5, 0);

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
      bodyMaterial.dispose();
      armMaterial.dispose();
      eyeMaterial.dispose();
    },
  };
}
