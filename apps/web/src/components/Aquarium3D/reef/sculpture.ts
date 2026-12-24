import * as THREE from 'three';
import type { Finish, MeshBuilder } from './meshBuilder';

/** How far a point is from the surface. Inside it is negative. */
export type Distance = (x: number, y: number, z: number) => number;

export const ball = (
  x: number,
  y: number,
  z: number,
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ry = rx,
  rz = rx,
) => {
  const [dx, dy, dz] = [(x - cx) / rx, (y - cy) / ry, (z - cz) / rz];
  const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
  return (length - 1) * Math.min(rx, ry, rz);
};

type Point = readonly [x: number, y: number, z: number];

/** A round limb from a to b that may get thicker or thinner on the way. */
export const limb = (
  x: number,
  y: number,
  z: number,
  a: Point,
  b: Point,
  from: number,
  to = from,
) => {
  const [bx, by, bz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
  const share = Math.max(
    0,
    Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)),
  );
  return (
    Math.sqrt((px - bx * share) ** 2 + (py - by * share) ** 2 + (pz - bz * share) ** 2) -
    (from + (to - from) * share)
  );
};

/** A box with rounded edges. */
export const box = (x: number, y: number, z: number, center: Point, half: Point, round: number) => {
  const dx = Math.abs(x - center[0]) - half[0] + round;
  const dy = Math.abs(y - center[1]) - half[1] + round;
  const dz = Math.abs(z - center[2]) - half[2] + round;
  return (
    Math.sqrt(Math.max(dx, 0) ** 2 + Math.max(dy, 0) ** 2 + Math.max(dz, 0) ** 2) +
    Math.min(Math.max(dx, dy, dz), 0) -
    round
  );
};

/** Joins two shapes with a soft seam, like clay. */
export const blend = (a: number, b: number, soft: number) => {
  const mix = Math.max(0, soft - Math.abs(a - b)) / soft;
  return Math.min(a, b) - mix * mix * soft * 0.25;
};

const BLOCK = 4;

/**
 * Turns a shape into a surface, for bodies that no grid can wrap around.
 * Every cell that the surface crosses gets one point ("surface nets").
 */
export function addSculpture(
  mesh: MeshBuilder,
  sculpture: {
    min: Point;
    max: Point;
    /** Size of the smallest details. Slow devices use larger ones. */
    cell: number;
    distance: Distance;
    finish: (point: THREE.Vector3, normal: THREE.Vector3) => Finish;
  },
) {
  const { min, max, distance, finish } = sculpture;
  const cell = sculpture.cell / Math.sqrt(Math.max(0.3, Math.min(1, mesh.detail)));
  const [nx, ny, nz] = [0, 1, 2].map((axis) => Math.ceil((max[axis] - min[axis]) / cell) + 1);
  const values = new Float32Array(nx * ny * nz);
  const indexOf = (i: number, j: number, k: number) => i + nx * (j + ny * k);

  // Most of the space is far from the surface. One look at each block tells.
  const reach = cell * BLOCK * 0.87 * 1.6;
  for (let bk = 0; bk < nz; bk += BLOCK) {
    for (let bj = 0; bj < ny; bj += BLOCK) {
      for (let bi = 0; bi < nx; bi += BLOCK) {
        const middle = distance(
          min[0] + (bi + (BLOCK - 1) / 2) * cell,
          min[1] + (bj + (BLOCK - 1) / 2) * cell,
          min[2] + (bk + (BLOCK - 1) / 2) * cell,
        );
        const far = Math.abs(middle) > reach;
        for (let k = bk; k < Math.min(nz, bk + BLOCK); k += 1) {
          for (let j = bj; j < Math.min(ny, bj + BLOCK); j += 1) {
            for (let i = bi; i < Math.min(nx, bi + BLOCK); i += 1) {
              values[indexOf(i, j, k)] = far
                ? middle
                : distance(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
            }
          }
        }
      }
    }
  }

  const points = new Int32Array(values.length).fill(-1);
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const step = cell * 0.5;
  for (let k = 0; k < nz - 1; k += 1) {
    for (let j = 0; j < ny - 1; j += 1) {
      for (let i = 0; i < nx - 1; i += 1) {
        const first = indexOf(i, j, k);
        let [sumX, sumY, sumZ, crossings] = [0, 0, 0, 0];
        for (let corner = 0; corner < 8; corner += 1) {
          const [ci, cj, ck] = [corner & 1, (corner >> 1) & 1, corner >> 2];
          const here = values[first + ci + nx * (cj + ny * ck)];
          for (let axis = 0; axis < 3; axis += 1) {
            if (corner & (1 << axis)) continue;
            const other = corner | (1 << axis);
            const there =
              values[first + (other & 1) + nx * (((other >> 1) & 1) + ny * (other >> 2))];
            if (here < 0 === there < 0) continue;
            const share = here / (here - there);
            sumX += ci + (axis === 0 ? share : 0);
            sumY += cj + (axis === 1 ? share : 0);
            sumZ += ck + (axis === 2 ? share : 0);
            crossings += 1;
          }
        }
        if (crossings === 0) continue;
        point.set(
          min[0] + (i + sumX / crossings) * cell,
          min[1] + (j + sumY / crossings) * cell,
          min[2] + (k + sumZ / crossings) * cell,
        );
        const { x, y, z } = point;
        normal
          .set(
            distance(x + step, y, z) - distance(x - step, y, z),
            distance(x, y + step, z) - distance(x, y - step, z),
            distance(x, y, z + step) - distance(x, y, z - step),
          )
          .normalize();
        points[first] = mesh.addPoint(point, finish(point, normal));
      }
    }
  }

  // Four cells share each edge that the surface crosses.
  const strides = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k += 1) {
    for (let j = 1; j < ny - 1; j += 1) {
      for (let i = 1; i < nx - 1; i += 1) {
        const first = indexOf(i, j, k);
        const inside = values[first] < 0;
        for (let axis = 0; axis < 3; axis += 1) {
          if (inside === values[first + strides[axis]] < 0) continue;
          const u = strides[(axis + 1) % 3];
          const v = strides[(axis + 2) % 3];
          const [a, b, c, d] = [
            points[first],
            points[first - u],
            points[first - u - v],
            points[first - v],
          ];
          if (a < 0 || b < 0 || c < 0 || d < 0) continue;
          if (inside) {
            mesh.addTriangle(a, b, c);
            mesh.addTriangle(a, c, d);
          } else {
            mesh.addTriangle(a, c, b);
            mesh.addTriangle(a, d, c);
          }
        }
      }
    }
  }
}
