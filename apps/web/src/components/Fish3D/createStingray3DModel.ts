import * as THREE from 'three';
import type { Fish3DModel } from './fish3DModel';
import { createBodyPaint } from './realistic/bodyPaint';
import { buildEyePair } from './realistic/fishGeometry';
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

const HALF_LENGTH = 1.08;
const HALF_WIDTH = 1.32;
const TAIL_FROM = -0.85;
const TAIL_LENGTH = 1.95;
const EYE = { x: 0.56, z: 0.27, radius: 0.085 };

/** Waves run along the wings from front to back. The tail sways after the turns. */
const STINGRAY_MOTION: Motion = {
  key: 'stingray',
  glsl: /* glsl */ `
float wingWave(vec3 p) {
  return uSwim.x - (1.1 - p.x) * 2.1 - abs(p.z) * 0.7;
}

vec3 bendPoint(vec3 p) {
  float wing = abs(p.z) / 1.32;
  float tail = clamp((-0.95 - p.x) / 1.85, 0.0, 1.0);
  p.y += 0.36 * uSwim.y * wing * wing * sin(wingWave(p));
  // The wings push the body the other way.
  p.y -= 0.05 * uSwim.y * sin(uSwim.x - 2.2);
  p.z += tail * tail * (0.26 * sin(uSwim.w * 0.45 - tail * 3.2) - 0.7 * uSwim.z);
  p.y += tail * tail * 0.14 * sin(uSwim.w * 0.36 - tail * 2.4);
  return p;
}

vec3 bendNormal(vec3 n, vec3 p) {
  float wing = abs(p.z) / 1.32;
  float amount = 0.36 * uSwim.y;
  float alongX = amount * wing * wing * 2.1 * cos(wingWave(p));
  float alongZ = amount * sign(p.z) * (2.0 * wing / 1.32 * sin(wingWave(p))
    - wing * wing * 0.7 * cos(wingWave(p)));
  return normalize(vec3(n.x - alongX * n.y, n.y, n.z - alongZ * n.y));
}
`,
};

/** The edge of the disc in this direction: 0 is behind and half a turn is the snout. */
function rimAt(turn: number) {
  const x = -Math.cos(turn);
  const z = Math.sin(turn);
  const power = 1.72;
  const reach =
    (Math.abs(x / HALF_LENGTH) ** power + Math.abs(z / HALF_WIDTH) ** power) ** (-1 / power);
  return { x: x * reach, z: z * reach };
}

const hill = (value: number, width: number) => Math.exp(-((value / width) ** 2));

/** The upper side: a ridge along the middle, thin wings, and a bump under each eye. */
function heightOf(x: number, z: number, out: number) {
  const thin = Math.sqrt(Math.max(0, 1 - out * out));
  const ridge = 0.27 * hill(z, 0.42) * hill(x - 0.12, 0.85);
  const brow = 0.1 * hill(Math.hypot(x - EYE.x + 0.03, Math.abs(z) - EYE.z), 0.15);
  return thin * (0.07 + ridge) + brow * thin;
}

/** Runs from the middle of the back (0) over the rim (0.5) to the middle of the belly (1). */
function discPoint(across: number, along: number) {
  const rim = rimAt(across * Math.PI * 2);
  // Closer rings near the rim, where the surface turns over.
  const out = Math.sin(along * Math.PI);
  const x = rim.x * out;
  const z = rim.z * out;
  const thin = Math.sqrt(Math.max(0, 1 - out * out));
  const y = along < 0.5 ? heightOf(x, z, out) : -thin * (0.05 + 0.1 * hill(z, 0.5));
  return {
    point: new THREE.Vector3(x, y, z),
    out: new THREE.Vector3(x * 0.2, Math.cos(along * Math.PI), z * 0.2),
  };
}

function buildDisc() {
  return buildSurface(96, 44, discPoint, {
    uv: (across, along) => [across, 1 - along],
    // Both halves share one picture.
    aSkin: (across, along) => [1 - Math.abs(across * 2 - 1), along],
  });
}

/** A whip with a low fin above and below its middle. */
function buildTail() {
  return buildSurface(
    16,
    40,
    (across, along) => {
      const angle = across * Math.PI * 2;
      const up = Math.cos(angle);
      const side = Math.sin(angle);
      const closed = Math.min(1, (1 - along) * 12);
      const thick = (0.085 * (1 - along) ** 0.8 + 0.012) * closed;
      const fin = 0.075 * smooth(0.45, 0.6, along) * (1 - smooth(0.82, 1, along));
      return {
        point: new THREE.Vector3(
          TAIL_FROM - along * TAIL_LENGTH,
          0.05 * (1 - along) + up * (thick + fin * Math.abs(up) ** 3),
          side * thick,
        ),
        out: new THREE.Vector3(0, up, side),
      };
    },
    {
      uv: (across, along) => [across, along],
      aSkin: (across, along) => [1 - Math.abs(across * 2 - 1), along],
    },
  );
}

type Spot = { x: number; z: number; size: number };

/** Bright round spots, scattered but never touching, and smaller towards the rim. */
function placeSpots(): Spot[] {
  const spots: Spot[] = [];
  for (let i = 0; i < 900; i += 1) {
    const x = (noise(i, 31) * 2 - 1) * HALF_LENGTH;
    const z = noise(i, 32) * HALF_WIDTH;
    const rim = (Math.abs(x) / HALF_LENGTH) ** 1.72 + (z / HALF_WIDTH) ** 1.72;
    if (rim > 0.86) continue;
    const size = (0.034 + 0.03 * noise(i, 33)) * (1.15 - 0.45 * rim);
    // One that touches the middle line would be cut in half by its mirror image.
    if (z < size * 1.5 || Math.hypot(x - EYE.x, z - EYE.z) < 0.19) continue;
    const crowded = spots.some(
      (other) => Math.hypot(other.x - x, other.z - z) < (other.size + size) * 1.75,
    );
    if (!crowded) spots.push({ x, z, size });
  }
  return spots;
}

/** Around the disc from behind to the snout, and from the back to the belly. */
function drawDisc() {
  const width = pictureSize(640);
  const height = pictureSize(512);
  const data = new Uint8Array(width * height * 4);
  const spots = placeSpots();
  for (let px = 0; px < width; px += 1) {
    const rim = rimAt(((px + 0.5) / width) * Math.PI);
    for (let py = 0; py < height; py += 1) {
      const along = (py + 0.5) / height;
      const out = Math.sin(along * Math.PI);
      const x = rim.x * out;
      const z = Math.abs(rim.z * out);
      const below = smooth(0.49, 0.53, along);

      let spot = 0;
      let ring = 0;
      for (const { x: sx, z: sz, size } of spots) {
        const reach = Math.hypot(x - sx, z - sz) / size;
        if (reach > 1.7) continue;
        spot = Math.max(spot, 1 - smooth(0.82, 1, reach));
        ring = Math.max(ring, 1 - smooth(1, 1.65, reach));
      }
      const cloud =
        0.5 + 0.25 * Math.sin(x * 7 + Math.sin(z * 9) * 1.3) + 0.25 * Math.sin(z * 8 - x * 3);
      const grain = noise(px, py);
      // Darker along the middle, and behind each eye where the ray breathes in.
      const ridge = 0.16 * hill(z, 0.2);
      const hole = 0.75 * (1 - smooth(0.03, 0.06, Math.hypot(x - 0.41, (z - 0.27) * 1.3)));
      const back =
        (0.92 - 0.2 * cloud - 0.1 * grain - ridge) * (1 - 0.32 * ring * (1 - spot)) * (1 - hole);
      const i = (py * width + px) * 4;
      data[i] = Math.round(clamp01(back * (1 - below) + 0.97 * below) * 255);
      data[i + 1] = Math.round(
        clamp01(0.12 * cloud * (1 - spot) * (1 - below) + 0.9 * below) * 255,
      );
      data[i + 2] = Math.round(clamp01(0.7 + 0.3 * grain) * 255);
      data[i + 3] = Math.round(clamp01(spot * (1 - below)) * 255);
    }
  }
  return toTexture(data, width, height);
}

/** Stripes in the color of the spots run along both sides of the tail. */
function drawTail() {
  const width = pictureSize(64);
  const height = pictureSize(256);
  const data = new Uint8Array(width * height * 4);
  for (let py = 0; py < height; py += 1) {
    const along = (py + 0.5) / height;
    for (let px = 0; px < width; px += 1) {
      const side = (px + 0.5) / width;
      const stripe = (1 - smooth(0.13, 0.2, Math.abs(side - 0.42))) * smooth(0.06, 0.16, along);
      const i = (py * width + px) * 4;
      data[i] = Math.round((0.78 - 0.3 * smooth(0.55, 0.9, along) * (1 - stripe)) * 255);
      data[i + 1] = Math.round(0.6 * smooth(0.75, 1, side) * 255);
      data[i + 2] = 255;
      data[i + 3] = Math.round(stripe * 255);
    }
  }
  return toTexture(data, width, height);
}

function makeParts() {
  return {
    disc: buildDisc(),
    tail: buildTail(),
    eyes: buildEyePair(EYE.x, heightOf(EYE.x, EYE.z, 0.5) + 0.01, EYE.z + 0.045, EYE.radius),
    discSkin: drawDisc(),
    tailSkin: drawTail(),
  };
}

// The same for every stingray, so they are made once and kept while the page is open.
let sharedParts: ReturnType<typeof makeParts> | null = null;

/** A blue-spotted ray: a flat disc with soft wings and a long tail. Forward is +X. */
export function createStingray3DModel(): Fish3DModel {
  const parts = (sharedParts ??= makeParts());
  const paint = createBodyPaint('around');
  const swim: SwimUniforms = {
    uSwim: { value: new THREE.Vector4() },
    uSpine: { value: new THREE.Vector4() },
    uGaze: { value: new THREE.Vector2() },
  };
  const bodyColor = new THREE.Color('#d9a04e');
  const finColor = new THREE.Color('#1f8bff');

  const discMaterial = createSkinMaterial(
    swim,
    { uSkin: { value: parts.discSkin }, uAccent: { value: finColor }, uPaint: paint.uPaint },
    STINGRAY_MOTION,
  );
  discMaterial.color = bodyColor;
  const tailMaterial = createSkinMaterial(
    swim,
    {
      uSkin: { value: parts.tailSkin },
      uAccent: { value: finColor },
      uPaint: { value: paint.blank },
    },
    STINGRAY_MOTION,
  );
  tailMaterial.color = bodyColor;
  const eyeMaterial = createEyeMaterial(swim, new THREE.Color('#e8c860'), STINGRAY_MOTION);

  const group = new THREE.Group();
  const body = new THREE.Mesh(parts.disc, discMaterial);
  body.name = 'fish-paintable-body';
  const tail = new THREE.Mesh(parts.tail, tailMaterial);
  tail.name = 'fish-fins';
  const eyes = new THREE.Mesh(parts.eyes, eyeMaterial);
  eyes.name = 'fish-eyes';
  group.add(body, tail, eyes);
  // Seen from above, so the spots show.
  group.rotation.set(0.45, -0.42, 0);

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
      discMaterial.dispose();
      tailMaterial.dispose();
      eyeMaterial.dispose();
    },
  };
}
