import * as THREE from 'three';
import { underwaterUniforms } from '../Aquarium3D/environment/underwaterLight';
import type { Fish3DModel } from './fish3DModel';
import { createBodyPaint } from './realistic/bodyPaint';
import { shapeSteps } from './realistic/fishDetail';
import { mergeParts } from './realistic/fishGeometry';
import { addPart, type Motion, type SwimUniforms } from './realistic/fishMaterials';
import { noise } from './realistic/fishTextures';

const BELL_RADIUS = 1;
const BELL_TOP = 1.5;
const LOBES = 16;

/** The bell from its top (0) to its rim (1), as the distance from the middle and the height. */
function bellProfile(share: number): [radius: number, y: number] {
  const angle = share * Math.PI * 0.56;
  return [
    BELL_RADIUS * Math.sin(angle) ** 0.92,
    BELL_TOP - 0.86 * (1 - Math.cos(angle)) - 0.1 * share ** 5,
  ];
}

// The bell closes quickly and opens slowly; what hangs under it follows later.
const JELLYFISH_MOTION: Motion = {
  key: 'jellyfish',
  glsl: /* glsl */ `
// How near the rim a point is or hangs from, how far down it hangs, and a number of its own.
attribute vec3 aJelly;

float squeeze(float phase) {
  float wave = 0.5 + 0.5 * sin(phase + 0.7 * sin(phase));
  return wave * wave * uSwim.y;
}

vec3 bendPoint(vec3 p) {
  float now = squeeze(uSwim.x);
  float late = squeeze(uSwim.x - aJelly.y * 2.6);
  p.xz *= 1.0 - 0.34 * late * aJelly.x * aJelly.x * (1.0 - 0.4 * aJelly.y);
  p.y += now * (0.16 - 0.24 * aJelly.x * aJelly.x) + aJelly.y * 0.34 * late;
  float loose = aJelly.y * aJelly.y;
  p.x += loose * (0.26 * sin(uSwim.w * 0.6 - aJelly.y * 4.2 + aJelly.z) - 0.5 * uSwim.z);
  p.z += loose * 0.22 * sin(uSwim.w * 0.47 - aJelly.y * 3.4 + aJelly.z * 1.7);
  // Each beat pushes the whole animal up, and then it sinks back.
  p.y += 0.12 * uSwim.y * sin(uSwim.x - 1.2);
  return p;
}

vec3 bendNormal(vec3 n, vec3 p) {
  return n;
}
`,
};

function buildBell() {
  const around = shapeSteps(96, LOBES * 4);
  const rings = shapeSteps(26, 14);
  const points: number[] = [];
  const uvs: number[] = [];
  const jelly: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= rings; i += 1) {
    const share = i / rings;
    const [radius, y] = bellProfile(share);
    for (let j = 0; j <= around; j += 1) {
      const u = j / around;
      const angle = u * Math.PI * 2;
      const lobe = Math.cos(angle * LOBES) * share ** 12;
      const r = radius * (1 + 0.012 * lobe);
      // Like a sphere: the canvas starts behind and mirrors front to back.
      points.push(-Math.cos(angle) * r, y - 0.032 * lobe, Math.sin(angle) * r);
      uvs.push(u, 1 - share);
      jelly.push(share, 0, 0);
      if (i === rings || j === around) continue;
      const a = i * (around + 1) + j;
      const b = a + around + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('aJelly', new THREE.Float32BufferAttribute(jelly, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute('normal');
  // The two edges of the canvas meet here and must be lit alike.
  const normal = new THREE.Vector3();
  const other = new THREE.Vector3();
  for (let i = 0; i <= rings; i += 1) {
    const a = i * (around + 1);
    normal.fromBufferAttribute(normals, a);
    normal.add(other.fromBufferAttribute(normals, a + around)).normalize();
    if (i === 0) normal.set(0, 1, 0);
    for (const at of [a, a + around]) normals.setXYZ(at, normal.x, normal.y, normal.z);
  }
  for (let j = 0; j <= around; j += 1) normals.setXYZ(j, 0, 1, 0);
  return geometry;
}

/** A strip that hangs down from a point. `width` and `ruffle` depend on how far down it is. */
function buildStrip(
  root: THREE.Vector3,
  length: number,
  rim: number,
  seed: number,
  turn: number,
  rows: number,
  columns: number,
  width: (down: number) => number,
  ruffle: (down: number, across: number) => number,
) {
  const points: number[] = [];
  const uvs: number[] = [];
  const jelly: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= rows; i += 1) {
    const down = i / rows;
    for (let j = 0; j <= columns; j += 1) {
      const across = (j / columns) * 2 - 1;
      const side = across * width(down);
      const out = ruffle(down, across);
      const taper = 1 - 0.45 * down;
      points.push(
        root.x * taper + Math.cos(turn) * side - Math.sin(turn) * out,
        root.y - down * length,
        root.z * taper + Math.sin(turn) * side + Math.cos(turn) * out,
      );
      uvs.push((across + 1) / 2, down);
      jelly.push(rim, down, seed);
      if (i === rows || j === columns) continue;
      const a = i * (columns + 1) + j;
      const b = a + columns + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('aJelly', new THREE.Float32BufferAttribute(jelly, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** The four rings that show through the bell, the frilly arms and the thin tentacles. */
function buildInside() {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i += 1) {
    const angle = (i / 4) * Math.PI * 2 + 0.6;
    const ring = new THREE.TorusGeometry(0.19, 0.05, 8, 22, Math.PI * 1.55);
    ring.rotateZ(-Math.PI * 0.775);
    ring.rotateX(-Math.PI / 2);
    ring.rotateY(Math.PI - angle);
    ring.translate(Math.cos(angle) * 0.36, BELL_TOP - 0.36, Math.sin(angle) * 0.36);
    const { count } = ring.getAttribute('position');
    const jelly = new Float32Array(count * 3);
    for (let at = 0; at < count; at += 1) jelly[at * 3] = 0.3;
    ring.setAttribute('aJelly', new THREE.BufferAttribute(jelly, 3));
    // Fully in color: the arms fade along v.
    ring.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2).fill(0), 2));
    parts.push(ring);

    const seed = i * 1.9;
    parts.push(
      buildStrip(
        new THREE.Vector3(Math.cos(angle) * 0.2, BELL_TOP - 0.5, Math.sin(angle) * 0.2),
        2.05 + noise(i, 2) * 0.35,
        0.15,
        seed,
        angle + 0.8,
        44,
        6,
        (down) => 0.02 + 0.19 * Math.sin(Math.PI * (0.18 + down * 0.8)) ** 1.1,
        (down, across) => 0.075 * across * Math.sin(down * 34 + seed + across),
      ),
    );
  }
  const tentacles = 28;
  const [radius, y] = bellProfile(1);
  for (let i = 0; i < tentacles; i += 1) {
    const angle = ((i + noise(i, 4) * 0.5) / tentacles) * Math.PI * 2;
    const root = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(
      radius * 0.985,
    );
    root.y = y + 0.02;
    parts.push(
      buildStrip(
        root,
        1.7 + noise(i, 6) * 1.1,
        1,
        noise(i, 8) * 1.6 + angle,
        // Half of them face the glass, so none of the sides looks bare.
        i % 2 ? 0 : angle + Math.PI / 2,
        18,
        1,
        (down) => 0.016 * (1 - down * 0.6),
        () => 0,
      ),
    );
  }
  return mergeParts(parts);
}

function createBellMaterial(swim: SwimUniforms, uniforms: Record<string, { value: unknown }>) {
  // Both walls of the bell show, the far one first.
  const material = new THREE.MeshStandardMaterial({
    roughness: 0.25,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  addPart(
    material,
    swim,
    {
      key: 'bell',
      uniforms: { ...uniforms, uGlow: underwaterUniforms.uGlow },
      vertexHead: 'varying vec2 vBell;',
      vertexMove: 'vBell = uv;',
      fragmentHead: /* glsl */ `
        varying vec2 vBell;
        uniform sampler2D uPaint;
        uniform vec3 uAccent;
        uniform float uGlow;`,
      color: /* glsl */ `
        vec4 painted = texture2D(uPaint, vBell);
        float down = 1.0 - vBell.y;
        float turn = vBell.x * 6.2831853;
        // Fine canals run to the rim and fork on the way.
        float canal = smoothstep(0.86, 1.0, abs(cos(turn * 8.0))) * smoothstep(0.24, 0.5, down);
        canal = max(canal, smoothstep(0.93, 1.0, abs(cos(turn * 24.0 + sin(down * 9.0) * 0.5)))
          * smoothstep(0.5, 0.85, down) * 0.6);
        float rim = smoothstep(0.93, 0.985, down);
        diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, max(rim * 0.75, canal * 0.4));
        diffuseColor.a = 0.3 + 0.2 * canal + 0.35 * rim;
        diffuseColor.rgb = mix(diffuseColor.rgb, painted.rgb, painted.a);
        diffuseColor.a = mix(diffuseColor.a, 0.9, painted.a);`,
      normal: /* glsl */ `
        // Seen edge-on there is more jelly to look through.
        float edgeOn = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.2);
        diffuseColor.a = min(1.0, diffuseColor.a + 0.5 * edgeOn);`,
      light: /* glsl */ `
        outgoingLight += diffuseColor.rgb * (0.22 + 0.45 * edgeOn) * uGlow;
        outgoingLight += skyMirror(normal, normalize(vViewPosition), 0.7);`,
    },
    JELLYFISH_MOTION,
  );
  return material;
}

function createInsideMaterial(swim: SwimUniforms) {
  const material = new THREE.MeshStandardMaterial({
    roughness: 0.5,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  material.forceSinglePass = true;
  addPart(
    material,
    swim,
    {
      key: 'inside',
      uniforms: { uGlow: underwaterUniforms.uGlow },
      vertexHead: 'varying vec2 vStrip;',
      vertexMove: 'vStrip = uv;',
      fragmentHead: 'varying vec2 vStrip;\nuniform float uGlow;',
      color: /* glsl */ `
        float frill = abs(vStrip.x * 2.0 - 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), 0.3 * frill * step(0.001, vStrip.y));
        diffuseColor.a = mix(0.82, 0.2, smoothstep(0.1, 1.0, vStrip.y));`,
      light: 'outgoingLight += diffuseColor.rgb * 0.3 * uGlow;',
    },
    JELLYFISH_MOTION,
  );
  return material;
}

function makeParts() {
  return { bell: buildBell(), inside: buildInside() };
}

// The same for every jellyfish, so they are made once and kept while the page is open.
let sharedParts: ReturnType<typeof makeParts> | null = null;

/** A moon jellyfish: a clear bell that beats, with rings, frilly arms and tentacles. Up is +Y. */
export function createJellyfish3DModel(): Fish3DModel {
  const parts = (sharedParts ??= makeParts());
  const paint = createBodyPaint('around');
  const swim: SwimUniforms = {
    uSwim: { value: new THREE.Vector4() },
    uSpine: { value: new THREE.Vector4() },
    uGaze: { value: new THREE.Vector2() },
  };
  const bodyColor = new THREE.Color('#a9c8ff');
  const finColor = new THREE.Color('#ff9ed2');

  const bellMaterial = createBellMaterial(swim, {
    uPaint: paint.uPaint,
    uAccent: { value: finColor },
  });
  bellMaterial.color = bodyColor;
  const insideMaterial = createInsideMaterial(swim);
  insideMaterial.color = finColor;

  const group = new THREE.Group();
  const inside = new THREE.Mesh(parts.inside, insideMaterial);
  inside.name = 'fish-fins';
  const body = new THREE.Mesh(parts.bell, bellMaterial);
  body.name = 'fish-paintable-body';
  // In this order, so the rings show through the bell.
  group.add(inside, body);
  group.rotation.x = 0.12;

  return {
    group,
    body,
    ...paint.model,
    swim: ({ phase, effort, curl, finPhase }) => {
      swim.uSwim.value.set(phase, effort, curl, finPhase);
    },
    setBodyColor: (color) => bodyColor.set(color),
    setFinColor: (color) => finColor.set(color),
    dispose: () => {
      paint.dispose();
      bellMaterial.dispose();
      insideMaterial.dispose();
    },
  };
}
