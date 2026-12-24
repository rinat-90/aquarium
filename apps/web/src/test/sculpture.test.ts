import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MeshBuilder } from '../components/Aquarium3D/reef/meshBuilder';
import { addSculpture, ball, limb } from '../components/Aquarium3D/reef/sculpture';

const finish = () => ({ color: new THREE.Color('#ffffff') });

function build(detail: number) {
  const mesh = new MeshBuilder(detail);
  addSculpture(mesh, {
    min: [-1.2, -1.2, -1.2],
    max: [1.2, 1.2, 1.2],
    cell: 0.08,
    distance: (x, y, z) =>
      Math.min(ball(x, y, z, 0, 0, 0, 0.7), limb(x, y, z, [0, 0, 0], [0, 1, 0], 0.15)),
    finish,
  });
  return mesh.build();
}

describe('a sculpture', () => {
  it('is closed: every edge joins two triangles that agree on what is outside', () => {
    const index = build(1).index!.array;
    const edges = new Set<string>();
    for (let at = 0; at < index.length; at += 3) {
      for (let side = 0; side < 3; side += 1) {
        edges.add(`${index[at + side]}>${index[at + ((side + 1) % 3)]}`);
      }
    }
    expect(edges.size).toBe(index.length);
    for (const edge of edges) expect(edges.has(edge.split('>').reverse().join('>'))).toBe(true);
  });

  it('faces outward and keeps its size with fewer triangles', () => {
    const volume = (geometry: THREE.BufferGeometry) => {
      const points = geometry.getAttribute('position');
      const index = geometry.index!.array;
      const corner = (at: number) => new THREE.Vector3().fromBufferAttribute(points, index[at]);
      let sum = 0;
      for (let at = 0; at < index.length; at += 3) {
        sum += corner(at).dot(corner(at + 1).cross(corner(at + 2))) / 6;
      }
      return sum;
    };
    const full = build(1);
    const light = build(0.3);
    const expected = (4 / 3) * Math.PI * 0.7 ** 3;
    expect(volume(full)).toBeGreaterThan(expected * 0.97);
    expect(volume(full)).toBeLessThan(expected * 1.1);
    expect(volume(light) / volume(full)).toBeCloseTo(1, 1);
    expect(light.index!.count).toBeLessThan(full.index!.count / 2);
  });
});
