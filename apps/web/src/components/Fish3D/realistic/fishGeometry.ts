import * as THREE from 'three';
import { shapeSteps } from './fishDetail';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Place from tail (-1) to nose (1), then the height above and below the middle, and half the width. */
export type Section = [place: number, top: number, bottom: number, width: number];

export type BodyShape = {
  sections: Section[];
  halfLength: number;
  /**
   * How the paint canvas wraps around the body. Saved paintings depend on it:
   * `sphere` has its poles at the back and belly, `rings` run from tail to nose.
   */
  paintLayout: 'sphere' | 'rings';
  /** How fine the mesh is. Fish that are only seen small need less than 1. */
  detail?: number;
};

type Wing = { height: number; middle: number; droop: number };

export type FinShape = {
  /** Where the fin grows from the body, as x and y. */
  root: [number, number][];
  /** Its outer edge, in the same direction. */
  edge: [number, number][];
  /** How freely the edge waves. */
  wave?: number;
  /** Bends the outer rays outwards, for a fan. */
  bow?: number;
  /** Fins in pairs sit this far from the middle and paddle instead of waving. */
  pairAt?: number;
  /** Makes a double fin: two that share their root and part this far towards the edge. */
  splay?: number;
  /** A pair held out to the sides like wings: `root` and `edge` are then x and the way out. */
  wing?: Wing;
  /** How much of the body color the whole fin takes, from 0 to 1. */
  bodyColor?: number;
  /** Shows only this share of the drawn rays, from the root. Leaves out the free tips of `finNotch`. */
  reach?: number;
  /** How black the outer edge is, and the first and last rays. */
  blackEdge?: number;
  blackSides?: number;
};

/** The body at one place, eased between the given sections. */
export function sectionAt(sections: Section[], place: number): Section {
  let next = sections.findIndex((section) => section[0] >= place);
  if (next < 1) next = next === 0 ? 1 : sections.length - 1;
  const before = sections[Math.max(0, next - 2)];
  const from = sections[next - 1];
  const to = sections[next];
  const after = sections[Math.min(sections.length - 1, next + 1)];
  const span = to[0] - from[0];
  const t = THREE.MathUtils.clamp((place - from[0]) / span, 0, 1);
  const ease = (i: 1 | 2 | 3) => {
    const slopeFrom = ((to[i] - before[i]) / (to[0] - before[0])) * span;
    const slopeTo = ((after[i] - from[i]) / (after[0] - from[0])) * span;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * from[i] +
      (t3 - 2 * t2 + t) * slopeFrom +
      (3 * t2 - 2 * t3) * to[i] +
      (t3 - t2) * slopeTo
    );
  };
  // The nose ends in a round tip, and the tail in a small one under its fin.
  const tip = Math.max(
    THREE.MathUtils.clamp((place - 0.8) / 0.2, 0, 1),
    THREE.MathUtils.clamp((-0.94 - place) / 0.06, 0, 1),
  );
  const round = Math.sqrt(1 - tip * tip);
  return [place, ease(1) * round, ease(2) * round, ease(3) * round];
}

export function buildBody({ sections, halfLength, paintLayout, detail = 1 }: BodyShape) {
  let geometry: THREE.BufferGeometry;
  if (paintLayout === 'sphere') {
    geometry = new THREE.SphereGeometry(
      1,
      shapeSteps(72 * detail, 16),
      shapeSteps(36 * detail, 12),
    );
  } else {
    const rings = shapeSteps(56 * detail, 16);
    const around = shapeSteps(40 * detail, 12);
    const points: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= rings; i += 1) {
      const place = -Math.cos((i / rings) * Math.PI);
      const radius = Math.sqrt(Math.max(0, 1 - place * place));
      for (let j = 0; j <= around; j += 1) {
        const angle = (j / around) * Math.PI * 2;
        points.push(place, Math.cos(angle) * radius, Math.sin(angle) * radius);
        uvs.push((place + 1) / 2, j / around);
        if (i === rings || j === around) continue;
        const a = i * (around + 1) + j;
        const b = a + around + 1;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
  }

  const positions = geometry.getAttribute('position');
  const normals = new Float32Array(positions.count * 3);
  const skin = new Float32Array(positions.count * 2);
  const surface = (place: number, angle: number, target: THREE.Vector3) => {
    const [, top, bottom, width] = sectionAt(sections, THREE.MathUtils.clamp(place, -1, 1));
    const up = Math.cos(angle);
    return target.set(place * halfLength, up * (up > 0 ? top : bottom), Math.sin(angle) * width);
  };
  const point = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const behind = new THREE.Vector3();
  const above = new THREE.Vector3();
  const below = new THREE.Vector3();
  for (let i = 0; i < positions.count; i += 1) {
    const place = THREE.MathUtils.clamp(positions.getX(i), -1, 1);
    const y = positions.getY(i);
    const z = positions.getZ(i);
    const angle = Math.atan2(z, y);
    surface(place, angle, point);
    if (Math.hypot(y, z) < 1e-5) {
      point.y = 0;
      point.z = 0;
    }
    // Exact normals, so no seam shows where the paint canvas meets itself.
    const near = THREE.MathUtils.clamp(place, -0.995, 0.995);
    surface(near + 0.004, angle, ahead).sub(surface(near - 0.004, angle, behind));
    surface(near, angle + 0.02, below).sub(surface(near, angle - 0.02, above));
    below.cross(ahead).normalize();
    if (place > 0.999) below.set(1, 0, 0);
    if (below.y * Math.cos(angle) + below.z * Math.sin(angle) < -0.01) below.negate();
    positions.setXYZ(i, point.x, point.y, point.z);
    normals.set([below.x, below.y, below.z], i * 3);
    skin[i * 2] = (place + 1) / 2;
    skin[i * 2 + 1] = Math.abs(angle) / Math.PI;
  }
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('aSkin', new THREE.BufferAttribute(skin, 2));
  geometry.computeBoundingSphere();
  return geometry;
}

const curve = (points: [number, number][]) =>
  new THREE.CatmullRomCurve3(
    points.map(([x, y]) => new THREE.Vector3(x, y, 0)),
    false,
    'centripetal',
  );

function buildFin(shape: FinShape, detail: number, side: number, splay = 0) {
  const {
    wave = 1,
    bow = 0,
    pairAt = 0,
    bodyColor = 0,
    blackEdge = 0,
    blackSides = 0,
    reach = 1,
  } = shape;
  const columns = shapeSteps(26 * detail, 8);
  const rows = shapeSteps(10 * detail, 5);
  const root = curve(shape.root);
  const edge = curve(shape.edge);
  const points: number[] = [];
  const uvs: number[] = [];
  const moves: number[] = [];
  const looks: number[] = [];
  const indices: number[] = [];
  const hinge = root.getPoint(0.5);
  for (let i = 0; i <= columns; i += 1) {
    const u = i / columns;
    const from = root.getPoint(u);
    const to = edge.getPoint(u);
    for (let j = 0; j <= rows; j += 1) {
      const v = j / rows;
      const point = from.clone().lerp(to, v);
      point.y += bow * (1 - 2 * u) * Math.sin(v * Math.PI);
      const cup = side ? 0 : 0.03 * Math.sin(v * Math.PI) * Math.sin(u * Math.PI);
      points.push(point.x, point.y, side * pairAt + cup + splay * v);
      uvs.push(u, v * reach);
      moves.push(v * wave, hinge.x, side * pairAt, side);
      looks.push(bodyColor, blackEdge, blackSides);
      if (i === columns || j === rows) continue;
      const a = i * (rows + 1) + j;
      const b = a + rows + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('aFin', new THREE.Float32BufferAttribute(moves, 4));
  geometry.setAttribute('aFinLook', new THREE.Float32BufferAttribute(looks, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function mergeParts(parts: THREE.BufferGeometry[]) {
  const merged = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  if (!merged) throw new Error('Could not merge the parts of an animal.');
  return merged;
}

/** Lays a flat fin out to one side, and down by its droop. */
function spreadWing(geometry: THREE.BufferGeometry, wing: Wing, side: number) {
  geometry.rotateX(side * (Math.PI / 2 + wing.droop));
  return geometry.translate(0, wing.height, side * wing.middle);
}

/** All fins in one mesh. */
export function buildFins(shapes: FinShape[], detail = 1) {
  return mergeParts(
    shapes.flatMap((shape) => {
      if (shape.pairAt !== undefined) return [1, -1].map((side) => buildFin(shape, detail, side));
      const { wing } = shape;
      if (wing) return [1, -1].map((side) => spreadWing(buildFin(shape, detail, 0), wing, side));
      if (shape.splay) return [1, -1].map((to) => buildFin(shape, detail, 0, to * shape.splay!));
      return [buildFin(shape, detail, 0)];
    }),
  );
}

/** Both eyes in one mesh, set into the head. */
export function buildEyes(body: BodyShape, place: number, height: number, radius: number) {
  const [, top, , width] = sectionAt(body.sections, place);
  const depth = width * Math.sqrt(Math.max(0, 1 - (height / top) ** 2));
  return buildEyePair(place * body.halfLength, height, depth, radius, body.detail);
}

/** Two eyes at this distance from the middle of the head. */
export function buildEyePair(x: number, y: number, depth: number, radius: number, detail = 1) {
  return mergeParts(
    [1, -1].map((side) => {
      const geometry = new THREE.SphereGeometry(
        1,
        shapeSteps(28 * detail, 10),
        shapeSteps(18 * detail, 8),
      );
      const local = geometry.getAttribute('position').clone();
      for (let i = 0; i < local.count; i += 1) local.setZ(i, local.getZ(i) * side);
      geometry.setAttribute('aEye', local);
      geometry.scale(radius, radius, radius * 0.62);
      geometry.translate(x, y, side * (depth - radius * 0.2));
      return geometry;
    }),
  );
}
