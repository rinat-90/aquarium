import * as THREE from 'three';
import { shapeSteps } from './fishDetail';
import { clamp01, smooth } from './fishTextures';

/** A long body made of bony rings, like those of seahorses and sea dragons. */
export type RingedShape = {
  /** The middle of the body from the snout to the tip of the tail: x, y, and half its depth. */
  spine: [x: number, y: number, radius: number][];
  rings: number;
  /** The body has rings from here on, as a share of its length; the head is smooth. */
  neck: number;
  /** Where the throat is drawn in under the head. */
  throat: number;
};

type Slice = { center: THREE.Vector3; along: THREE.Vector3; radius: number; share: number };

export function createRingedBody({ spine, rings, neck, throat }: RingedShape) {
  const path = new THREE.CatmullRomCurve3(
    spine.map(([x, y]) => new THREE.Vector3(x, y, 0)),
    false,
    'centripetal',
  );
  path.arcLengthDivisions = 400;

  /** How far a bony ring stands out at this place, from 0 to 1. */
  const ringAt = (share: number) =>
    smooth(neck, neck + 0.05, share) * (0.5 + 0.5 * Math.cos(share * rings * Math.PI * 2)) ** 2;

  /** The body cut across at this place, from the snout (0) to the tail (1). */
  const sliceAt = (share: number): Slice => {
    const t = path.getUtoTmapping(share, 0);
    const place = t * (spine.length - 1);
    const index = Math.min(spine.length - 2, Math.floor(place));
    const step = place - index;
    const radius = THREE.MathUtils.lerp(
      spine[index][2],
      spine[index + 1][2],
      (smooth(0, 1, step) + step) / 2,
    );
    const ends = Math.sqrt(clamp01(share / 0.006)) * Math.sqrt(clamp01((1 - share) / 0.01));
    return { center: path.getPoint(t), along: path.getTangent(t), radius: radius * ends, share };
  };

  /** A point of the skin. Angle 0 is the back. */
  const pointAt = (slice: Slice, angle: number, target: THREE.Vector3) => {
    const { center, along, radius, share } = slice;
    // The rings are not round: they have edges, with a knob on each.
    const around = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
    const knob = [0.62, 1.55, 2.5].reduce(
      (most, corner) => Math.max(most, Math.exp(-(((around - corner) / 0.24) ** 2))),
      0,
    );
    const body = smooth(neck, neck + 0.05, share);
    const out = radius * (1 + ringAt(share) * (0.05 + 0.15 * knob) + 0.05 * knob * body);
    // The throat is drawn in, where the head bends down from the neck.
    const drawnIn = Math.exp(-(((share - throat) / 0.045) ** 2));
    const up = Math.cos(angle) * out * (Math.cos(angle) < 0 ? 1 - 0.45 * drawnIn : 1);
    return target.set(
      center.x + along.y * up,
      center.y - along.x * up,
      Math.sin(angle) * out * 0.8,
    );
  };

  /** The skin from the snout to the tail. The paint and the skin picture run the other way. */
  const build = () => {
    // A ring needs two rows at least: one that stands out and one that does not.
    const rows = shapeSteps(rings * 4, rings * 2);
    const around = shapeSteps(30, 16);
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
      const here = sliceAt(share);
      const beside = sliceAt(near);
      const next = sliceAt(near + 0.0025);
      const last = sliceAt(near - 0.0025);
      for (let j = 0; j <= around; j += 1) {
        const angle = (j / around) * Math.PI * 2;
        pointAt(here, angle, point);
        points.push(point.x, point.y, point.z);
        pointAt(next, angle, ahead).sub(pointAt(last, angle, behind));
        pointAt(beside, angle + 0.05, above).sub(pointAt(beside, angle - 0.05, below));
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
    return body;
  };

  return { ringAt, sliceAt, build };
}
