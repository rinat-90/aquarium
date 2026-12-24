import * as THREE from 'three';
import type { HidingPlace, RestingPlaces } from '@aquarium/aquarium-engine';

import { depthToZ } from '../../../features/aquarium-customization/decorationPlace';
import { getSeabedScreenY } from './seabedGeometry';

/** The screen is searched in cells of this size. Fine enough for an octopus. */
const COLUMNS = 160;
const ROWS = 90;

/** Half of an octopus and of a resting stingray of size 1. */
const OCTOPUS = { width: 0.42, height: 0.5, middle: 0.55, behind: 0.6 };
const STINGRAY = { width: 1, height: 0.3 };

/** An octopus behind something is hidden this well, and looks out this far. */
const HIDDEN = 0.86;
const PEEKING = { least: 0.12, most: 0.36 };

const BACK_Z = -4.2;
const SAND_ROWS = [0.7, 0.8, 0.9, 1];
const SAND_STEP = 0.06;
const MAX_HIDING_PLACES = 8;

/** Where the sand is at this share of the screen width and distance, in the tank. */
export function getSandPoint(
  camera: THREE.PerspectiveCamera,
  screenX: number,
  z: number,
): THREE.Vector3 {
  const nearness = z > 0 ? z / depthToZ(1) : -z / depthToZ(0);
  const screenY =
    getSeabedScreenY(screenX) + 0.012 + Math.max(0, nearness) * 0.085 + nearness * 0.006;
  const direction = new THREE.Vector3(screenX * 2 - 1, 1 - screenY * 2, 0.5)
    .unproject(camera)
    .sub(camera.position);
  return direction.multiplyScalar((z - camera.position.z) / direction.z).add(camera.position);
}

type Point = RestingPlaces['sand'][number];

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

type Cells = { front: Float32Array; back: Float32Array };

/** What the decorations cover on the screen: the nearest and farthest z in every cell. */
function coverCells(camera: THREE.PerspectiveCamera, bodies: Iterable<THREE.Mesh>): Cells {
  const front = new Float32Array(COLUMNS * ROWS).fill(-Infinity);
  const back = new Float32Array(COLUMNS * ROWS).fill(Infinity);
  const viewProjection = new THREE.Matrix4().multiplyMatrices(
    camera.projectionMatrix,
    camera.matrixWorldInverse,
  );
  const point = new THREE.Vector3();

  for (const body of bodies) {
    body.updateWorldMatrix(true, false);
    const { position, instanceMatrix } = body.geometry.attributes as Record<
      string,
      THREE.BufferAttribute | undefined
    >;
    if (!position || instanceMatrix) continue;

    const seen = new Float32Array(position.count * 3);
    for (let vertex = 0; vertex < position.count; vertex++) {
      point.fromBufferAttribute(position, vertex).applyMatrix4(body.matrixWorld);
      const { z } = point;
      point.applyMatrix4(viewProjection);
      seen[vertex * 3] = (point.x / 2 + 0.5) * COLUMNS - 0.5;
      seen[vertex * 3 + 1] = (0.5 - point.y / 2) * ROWS - 0.5;
      seen[vertex * 3 + 2] = z;
    }

    const { index } = body.geometry;
    const corners = index ? index.count : position.count;
    for (let corner = 0; corner + 2 < corners; corner += 3) {
      const a = (index ? index.getX(corner) : corner) * 3;
      const b = (index ? index.getX(corner + 1) : corner + 1) * 3;
      const c = (index ? index.getX(corner + 2) : corner + 2) * 3;
      const [ax, ay, bx, by, cx, cy] = [
        seen[a],
        seen[a + 1],
        seen[b],
        seen[b + 1],
        seen[c],
        seen[c + 1],
      ];
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-6) continue;

      const firstColumn = Math.max(0, Math.ceil(Math.min(ax, bx, cx)));
      const lastColumn = Math.min(COLUMNS - 1, Math.floor(Math.max(ax, bx, cx)));
      const firstRow = Math.max(0, Math.ceil(Math.min(ay, by, cy)));
      const lastRow = Math.min(ROWS - 1, Math.floor(Math.max(ay, by, cy)));
      for (let row = firstRow; row <= lastRow; row++) {
        for (let column = firstColumn; column <= lastColumn; column++) {
          const u = ((bx - column) * (cy - row) - (by - row) * (cx - column)) / area;
          const v = ((cx - column) * (ay - row) - (cy - row) * (ax - column)) / area;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const z = u * seen[a + 2] + v * seen[b + 2] + (1 - u - v) * seen[c + 2];
          const cell = row * COLUMNS + column;
          if (z > front[cell]) front[cell] = z;
          if (z < back[cell]) back[cell] = z;
        }
      }
    }
  }
  return { front, back };
}

/**
 * Finds places for the animals that live on the floor: behind the decorations as
 * they stand now, and on the free sand. It looks at the shapes on the screen, so
 * nobody hides behind a thin column or in the open middle of an arch.
 */
export function findRestingPlaces(
  camera: THREE.PerspectiveCamera,
  bodies: Iterable<THREE.Mesh>,
  size: number,
): RestingPlaces {
  camera.updateMatrixWorld();
  const { front, back } = coverCells(camera, bodies);
  const corner = new THREE.Vector3();

  /** The cells that something around this point takes on the screen. */
  const forCells = (
    at: { x: number; y: number; z: number },
    halfWidth: number,
    halfHeight: number,
    visit: (cell: number) => void,
  ): number => {
    corner.set(at.x - halfWidth, at.y + halfHeight, at.z).project(camera);
    const left = Math.round((corner.x / 2 + 0.5) * COLUMNS - 0.5);
    const top = Math.round((0.5 - corner.y / 2) * ROWS - 0.5);
    corner.set(at.x + halfWidth, at.y - halfHeight, at.z).project(camera);
    const right = Math.round((corner.x / 2 + 0.5) * COLUMNS - 0.5);
    const bottom = Math.round((0.5 - corner.y / 2) * ROWS - 0.5);
    let count = 0;
    for (let row = Math.max(0, top); row <= Math.min(ROWS - 1, bottom); row++) {
      for (let column = left; column <= right; column++) {
        count += 1;
        if (column >= 0 && column < COLUMNS) visit(row * COLUMNS + column);
      }
    }
    return count;
  };

  const width = OCTOPUS.width * size;
  const height = OCTOPUS.height * size;

  /** Which part of an octopus here is behind something. */
  const coveredPart = (sand: THREE.Vector3) => {
    let covered = 0;
    const middle = { x: sand.x, y: sand.y + OCTOPUS.middle * size, z: sand.z };
    const all = forCells(middle, width, height, (cell) => {
      if (front[cell] > sand.z) covered += 1;
    });
    return all ? covered / all : 0;
  };

  /** Right behind what stands here, or null where nothing does. */
  const behind = (screenX: number): THREE.Vector3 | null => {
    let farthest = Infinity;
    let nearest = -Infinity;
    const start = getSandPoint(camera, screenX, 0);
    start.y += OCTOPUS.middle * size;
    forCells(start, width, height, (cell) => {
      if (back[cell] < farthest) farthest = back[cell];
      if (front[cell] > nearest) nearest = front[cell];
    });
    if (nearest === -Infinity) return null;
    const z = farthest - OCTOPUS.behind * size;
    return z < BACK_Z ? null : getSandPoint(camera, screenX, z);
  };

  const hiding: HidingPlace[] = [];
  const step = 1 / COLUMNS;
  for (let screenX = 0.1; screenX <= 0.9; screenX += step * 2) {
    const hidden = behind(screenX);
    if (!hidden || coveredPart(hidden) < HIDDEN) continue;

    // The shortest way to where half of it shows, to the left or to the right.
    let peek: THREE.Vector3 | null = null;
    for (let shift = step; shift < 0.2 && !peek; shift += step) {
      for (const side of [-shift, shift]) {
        if (screenX + side < 0.06 || screenX + side > 0.94) continue;
        const beside = getSandPoint(camera, screenX + side, hidden.z);
        const covered = coveredPart(beside);
        if (covered >= PEEKING.least && covered <= PEEKING.most) {
          peek = beside;
          break;
        }
      }
    }
    if (!peek) continue;

    // One place for each side of a decoration, with the shortest way out.
    const found = { hidden: { ...hidden }, peek: { ...peek } };
    const same = hiding.findIndex((other) => distance(other.peek, found.peek) < 1);
    if (same === -1) hiding.push(found);
    else if (
      distance(found.hidden, found.peek) < distance(hiding[same].hidden, hiding[same].peek)
    ) {
      hiding[same] = found;
    }
    if (hiding.length === MAX_HIDING_PLACES) break;
  }

  const sand: RestingPlaces['sand'] = [];
  for (const depth of SAND_ROWS) {
    const z = depthToZ(depth);
    for (let screenX = 0.14; screenX <= 0.86; screenX += SAND_STEP) {
      const place = getSandPoint(camera, screenX, z);
      let isFree = true;
      forCells(place, STINGRAY.width * size, STINGRAY.height * size, (cell) => {
        // Things far behind do not matter.
        if (front[cell] > z - 0.9) isFree = false;
      });
      if (isFree) sand.push({ ...place });
    }
  }

  return { hiding, sand };
}

const WAIT_SECONDS = 0.4;

/**
 * Keeps the places up to date. Looking for them takes a moment on a slow TV, so it
 * happens only with such an animal in the tank, once after decorations moved.
 */
export function createRestingPlaceFinder(
  find: (size: number) => RestingPlaces,
  tell: (places: RestingPlaces) => void,
) {
  let found = '';
  let wanted = '';
  let waited = 0;

  return {
    /** `size` is that of the largest animal that needs a place, or 0 without any. */
    update(deltaTime: number, layoutVersion: number, size: number) {
      if (size === 0) return;
      const key = `${layoutVersion}/${size.toFixed(1)}`;
      if (key === found) return;
      waited = key === wanted ? waited + deltaTime : 0;
      wanted = key;
      if (waited < WAIT_SECONDS) return;
      found = key;
      tell(find(size));
    },
  };
}
