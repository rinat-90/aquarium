import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  buildBody,
  buildEyes,
  buildFins,
  sectionAt,
  type BodyShape,
  type Section,
} from '../components/Fish3D/realistic/fishGeometry';

const sections: Section[] = [
  [-1, 0.1, 0.1, 0.05],
  [0, 0.5, 0.4, 0.3],
  [1, 0.2, 0.2, 0.15],
];

describe('the shape of a realistic fish', () => {
  it('follows the given sections and closes at the nose', () => {
    expect(sectionAt(sections, 0).slice(1)).toEqual([0.5, 0.4, 0.3]);
    expect(sectionAt(sections, 1)[1]).toBeCloseTo(0);
  });

  it.each(['sphere', 'rings'] as const)('faces outwards everywhere (%s)', (paintLayout) => {
    const shape: BodyShape = { sections, halfLength: 1, paintLayout };
    const body = buildBody(shape);
    const position = body.getAttribute('position');
    const index = body.getIndex()!;
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let volume = 0;
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(position, index.getX(i));
      b.fromBufferAttribute(position, index.getX(i + 1));
      c.fromBufferAttribute(position, index.getX(i + 2));
      volume += a.dot(b.cross(c)) / 6;
    }
    // Triangles wound the wrong way would turn the body inside out.
    expect(volume).toBeGreaterThan(0.1);
    for (const name of ['position', 'normal', 'uv', 'aSkin']) {
      expect(Array.from(body.getAttribute(name).array).every(Number.isFinite)).toBe(true);
    }
  });

  it('sets one eye on each side, and doubles only the paired fins', () => {
    const eyes = buildEyes({ sections, halfLength: 1, paintLayout: 'sphere' }, 0.6, 0.1, 0.05);
    eyes.computeBoundingBox();
    expect(eyes.boundingBox!.max.z).toBeCloseTo(-eyes.boundingBox!.min.z);

    const fin = {
      root: [
        [0, 0],
        [0.2, 0],
      ] as [number, number][],
      edge: [
        [0, 0.5],
        [0.2, 0.5],
      ] as [number, number][],
    };
    const single = buildFins([fin]).getAttribute('position').count;
    expect(buildFins([{ ...fin, pairAt: 0.1 }]).getAttribute('position').count).toBe(single * 2);
  });
});
