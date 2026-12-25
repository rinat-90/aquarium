import * as THREE from 'three';
import { shapeSteps } from './fishDetail';

type SurfacePoint = {
  point: THREE.Vector3;
  /** Roughly away from the inside, to tell the two sides of the surface apart. */
  out: THREE.Vector3;
};

/**
 * A closed skin over any shape, with smooth normals and no seam. `across` runs around
 * the shape and `along` from one end to the other, both from 0 to 1. Extra attributes
 * are given for each point.
 */
export function buildSurface(
  fullColumns: number,
  fullRows: number,
  at: (across: number, along: number) => SurfacePoint,
  attributes: Record<string, (across: number, along: number) => number[]>,
) {
  const columns = shapeSteps(fullColumns);
  const rows = shapeSteps(fullRows);
  const positions: number[] = [];
  const normals: number[] = [];
  const extra = Object.entries(attributes).map(([name, read]) => ({
    name,
    read,
    size: read(0, 0).length,
    values: [] as number[],
  }));
  const step = 0.002;
  const first = new THREE.Vector3();
  const second = new THREE.Vector3();
  for (let i = 0; i <= rows; i += 1) {
    const along = i / rows;
    // The ends are single points, so their normal is read next to them.
    const near = THREE.MathUtils.clamp(along, step * 2, 1 - step * 2);
    for (let j = 0; j <= columns; j += 1) {
      const across = j / columns;
      const { point, out } = at(across, along);
      first.subVectors(at(across + step, near).point, at(across - step, near).point);
      second.subVectors(at(across, near + step).point, at(across, near - step).point);
      const normal = first.cross(second).normalize();
      if (normal.dot(out) < 0) normal.negate();
      positions.push(point.x, point.y, point.z);
      normals.push(normal.x, normal.y, normal.z);
      for (const { read, values } of extra) values.push(...read(across, along));
    }
  }

  const corner = (index: number, from: number[]) =>
    new THREE.Vector3(from[index * 3], from[index * 3 + 1], from[index * 3 + 2]);
  const indices: number[] = [];
  const addTriangle = (a: number, b: number, c: number) => {
    const [p, q, r] = [a, b, c].map((index) => corner(index, positions));
    const facing = q
      .sub(p)
      .cross(r.sub(p))
      .dot(corner(a, normals).add(corner(b, normals)).add(corner(c, normals)));
    if (facing >= 0) indices.push(a, b, c);
    else indices.push(a, c, b);
  };
  for (let i = 0; i < rows; i += 1) {
    for (let j = 0; j < columns; j += 1) {
      const a = i * (columns + 1) + j;
      const b = a + columns + 1;
      addTriangle(a, b, a + 1);
      addTriangle(b, b + 1, a + 1);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  for (const { name, size, values } of extra) {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  }
  geometry.setIndex(indices);
  return geometry;
}
