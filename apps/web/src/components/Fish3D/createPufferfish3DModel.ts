import * as THREE from 'three';
import { createRealisticFish, type FishKind } from './realistic/createRealisticFish';
import { mergeParts } from './realistic/fishGeometry';
import { SWIM_GLSL, type Motion } from './realistic/fishMaterials';
import { noise, smooth } from './realistic/fishTextures';

/** A white belly, a sandy back with dark spots, and a small mouth with a beak. */
function pufferTones(x: number, y: number) {
  const edge = 0.5 + 0.03 * Math.sin(x * 13) + 0.02 * Math.sin(x * 31 + 1);
  const pale = smooth(edge - 0.05, edge + 0.07, y);
  let dark = 0;
  // One spot in most cells of a loose grid, so that none run into each other.
  const [columns, rows] = [19, 8];
  const column = Math.floor(x * columns);
  const row = Math.floor(y * rows);
  for (let i = column - 1; i <= column + 1; i += 1) {
    for (let j = row - 1; j <= row + 1; j += 1) {
      const at = [i + 0.5 + (noise(i, j) - 0.5) * 0.6, j + 0.5 + (noise(j, i + 7) - 0.5) * 0.6];
      const size = 0.2 + noise(i + 3, j) * 0.18;
      const reach = Math.hypot(x * columns - at[0], y * rows - at[1]) / size;
      dark = Math.max(dark, (1 - smooth(0.75, 1.15, reach)) * 0.72);
    }
  }
  dark *= 1 - smooth(edge - 0.12, edge - 0.02, y);
  dark *= 1 - smooth(0.9, 0.95, x);
  // The mouth: a short line that turns up, with a pale lip around it.
  const lip = 0.55 + (1 - x) * 0.9;
  const mouth = (1 - smooth(0.02, 0.05, Math.abs(y - lip))) * smooth(0.962, 0.968, x);
  return {
    pale: Math.max(pale * 0.95, 0.4 * smooth(0.955, 0.985, x)),
    accent: 0,
    dark: Math.max(dark, mouth * 0.75),
  };
}

/** Everything moves outwards with the skin: the fins stay on it and the eyes in it. */
const PUFFER_MOTION: Motion = {
  key: 'puffer',
  glsl: /* glsl */ `
${SWIM_GLSL.replaceAll('bendPoint', 'bendSpine').replaceAll('bendNormal', 'turnNormal')}
uniform float uPuff;
// From the skin to the tip of a thorn, and 0 everywhere else.
attribute vec3 aThorn;

vec3 swell(vec3 p) {
  float middle = (p.x - 0.12) / 1.12;
  float round = max(0.0, 1.0 - middle * middle);
  float low = 1.0 - smoothstep(-0.5, 0.35, p.y);
  p.yz *= 1.0 + uPuff * round * vec2(0.42 + 0.34 * low, 0.72);
  return p;
}

vec3 bendPoint(vec3 p) {
  return bendSpine(swell(p) + aThorn * (0.1 + 0.9 * uPuff));
}

vec3 bendNormal(vec3 n, vec3 p) {
  float middle = (p.x - 0.12) / 1.12;
  float round = max(0.0, 1.0 - middle * middle);
  // A rounder body looks more to the front and the back near its ends.
  n.x += uPuff * 0.75 * middle * step(0.0, 1.0 - abs(middle));
  return turnNormal(normalize(n / vec3(1.0, 1.0 + uPuff * round * vec2(0.5, 0.72))), p);
}
`,
};

const THORNS = 230;

/** Thorns that lie flat in the skin, and stand up when the fish blows itself up. */
function addThorns({ body, fins, eyes }: Record<'body' | 'fins' | 'eyes', THREE.BufferGeometry>) {
  const position = body.getAttribute('position');
  const normal = body.getAttribute('normal');
  const uv = body.getAttribute('uv');
  const skin = body.getAttribute('aSkin');
  const [columns, rows] = [72, 36];
  const points: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const skins: number[] = [];
  const thorns: number[] = [];
  const out = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  const corner = new THREE.Vector3();
  for (let i = 0; i < THORNS; i += 1) {
    // Spread evenly over the sphere that the body was made from.
    const row = Math.round((Math.acos(1 - (2 * (i + 0.5)) / THORNS) / Math.PI) * rows);
    const column = Math.round(((i * 0.618034) % 1) * columns);
    const at = row * (columns + 1) + column;
    const place = skin.getX(at);
    // None on the face, near the tail, or under an eye.
    if (place > 0.9 || place < 0.14) continue;
    if (Math.hypot(place - 0.815, (skin.getY(at) - 0.3) * 0.7) < 0.11) continue;
    out.fromBufferAttribute(normal, at);
    side.set(-out.z, 0, out.x).normalize();
    up.crossVectors(out, side);
    const length = 0.17 * (0.8 + noise(i, 5) * 0.4);
    for (let face = 0; face < 4; face += 1) {
      for (const [turn, reach] of [
        [face, 0],
        [face + 1, 0],
        [face + 0.5, 1],
      ]) {
        const angle = (turn / 4) * Math.PI * 2;
        corner.copy(side).multiplyScalar(Math.cos(angle)).addScaledVector(up, Math.sin(angle));
        const width = reach ? 0 : 0.021;
        points.push(
          position.getX(at) + corner.x * width,
          position.getY(at) + corner.y * width,
          position.getZ(at) + corner.z * width,
        );
        corner.multiplyScalar(0.8).addScaledVector(out, 0.6).normalize();
        normals.push(corner.x, corner.y, corner.z);
        uvs.push(uv.getX(at), uv.getY(at));
        skins.push(place, skin.getY(at));
        // They lean back a little, like hair.
        thorns.push(
          (out.x - 0.35) * length * reach,
          out.y * length * reach,
          out.z * length * reach,
        );
      }
    }
  }
  const coat = new THREE.BufferGeometry();
  coat.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  coat.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  coat.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  coat.setAttribute('aSkin', new THREE.Float32BufferAttribute(skins, 2));
  coat.setAttribute('aThorn', new THREE.Float32BufferAttribute(thorns, 3));
  coat.setIndex(Array.from({ length: points.length / 3 }, (_, index) => index));
  for (const shape of [body, fins, eyes]) {
    const { count } = shape.getAttribute('position');
    shape.setAttribute('aThorn', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  }
  return { body: mergeParts([body, coat]), fins, eyes };
}

/** A pufferfish: a box of a body with large eyes and small, busy fins. Forward is +X. */
const PUFFERFISH: FishKind = {
  body: {
    halfLength: 1.25,
    paintLayout: 'sphere',
    sections: [
      [-1, 0.12, 0.12, 0.09],
      [-0.8, 0.17, 0.17, 0.14],
      [-0.5, 0.33, 0.34, 0.3],
      [-0.15, 0.49, 0.55, 0.49],
      [0.2, 0.55, 0.62, 0.57],
      [0.5, 0.52, 0.56, 0.55],
      [0.75, 0.42, 0.41, 0.43],
      [0.9, 0.29, 0.29, 0.3],
      [1, 0.19, 0.2, 0.2],
    ],
  },
  fins: [
    // Tail
    {
      root: [
        [-1.08, 0.12],
        [-1.13, 0],
        [-1.08, -0.12],
      ],
      edge: [
        [-1.6, 0.34],
        [-1.76, 0.2],
        [-1.8, 0],
        [-1.76, -0.2],
        [-1.6, -0.34],
      ],
      bow: 0.05,
      wave: 0.7,
    },
    // Back and belly, both far behind
    {
      root: [
        [-0.52, 0.34],
        [-0.64, 0.28],
        [-0.76, 0.22],
      ],
      edge: [
        [-0.72, 0.76],
        [-0.92, 0.78],
        [-1.05, 0.62],
        [-0.98, 0.38],
      ],
      wave: 0.9,
    },
    {
      root: [
        [-0.52, -0.34],
        [-0.64, -0.28],
        [-0.76, -0.22],
      ],
      edge: [
        [-0.72, -0.72],
        [-0.9, -0.74],
        [-1.03, -0.6],
        [-0.98, -0.36],
      ],
      wave: 0.9,
    },
    // Side fins
    {
      root: [
        [0.12, 0.12],
        [0.07, -0.02],
        [0.12, -0.16],
      ],
      edge: [
        [-0.18, 0.32],
        [-0.38, 0.2],
        [-0.44, -0.04],
        [-0.36, -0.26],
        [-0.14, -0.36],
      ],
      pairAt: 0.55,
    },
  ],
  skin: { tones: pufferTones, belly: 0.3 },
  finRays: 15,
  finClear: 0.35,
  finRootMix: 0.25,
  eye: { place: 0.63, height: 0.24, radius: 0.19, iris: '#d9a93a' },
  stroke: 0.55,
  ripple: 0.13,
  motion: PUFFER_MOTION,
  dress: addThorns,
};

export const createPufferfish3DModel = () => createRealisticFish(PUFFERFISH);
