import * as THREE from 'three';

/** What one point of a reef object looks like and how the water moves it. */
export type Finish = {
  color: THREE.Color;
  /** How far the current moves this point, in tank units. 0 is fixed. */
  sway?: number;
  /** Points with the same phase move together. */
  phase?: number;
  /** 0 is lit by the tank, 1 shines by itself. */
  glow?: number;
  /** Surface texture: above 0 for coral polyps, below 0 for rough stone. */
  grain?: number;
};

type Ring = { center: THREE.Vector3; radius: number; finish: Finish };

/** Small repeatable random generator, so an object looks the same on every screen. */
export function createRandom(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(next, {
    between: (min: number, max: number) => min + (max - min) * next(),
  });
}

export type Random = ReturnType<typeof createRandom>;

/** Smooth bumps without a visible grid, about -1 to 1. */
export function bumps(x: number, y: number, z: number): number {
  return (
    (Math.sin(x * 1.7 + Math.sin(y * 1.3 + z * 0.7) * 1.4) +
      Math.sin(y * 1.9 + Math.sin(z * 1.6 - x * 0.8) * 1.3) +
      Math.sin(z * 1.8 + Math.sin(x * 1.1 + y * 0.9) * 1.5)) /
    3
  );
}

/**
 * Collects every part of an object in one mesh, so it takes one draw call no
 * matter how many branches or tentacles it has.
 */
export class MeshBuilder {
  private positions: number[] = [];
  private colors: number[] = [];
  private motion: number[] = [];
  private indices: number[] = [];
  readonly detail: number;

  /** Below 1, surfaces and branches get fewer triangles. The shape stays the same. */
  constructor(detail = 1) {
    this.detail = detail;
  }

  private reduce(count: number, minimum: number) {
    return count <= minimum ? count : Math.max(minimum, Math.round(count * this.detail));
  }

  addPoint(point: THREE.Vector3, finish: Finish): number {
    this.positions.push(point.x, point.y, point.z);
    this.colors.push(finish.color.r, finish.color.g, finish.color.b);
    this.motion.push(finish.sway ?? 0, finish.phase ?? 0, finish.glow ?? 0, finish.grain ?? 0);
    return this.positions.length / 3 - 1;
  }

  /** Joins three points. Seen from outside, they run counterclockwise. */
  addTriangle(a: number, b: number, c: number) {
    this.indices.push(a, b, c);
  }

  /**
   * A grid of points joined into a surface. A sheet stays open at the sides.
   * The other two are round: 'down' has its first row at the top, 'up' at the
   * bottom. This decides which side is the outside.
   */
  addGrid(
    fullRows: number,
    fullColumns: number,
    pointAt: (row: number, column: number) => { point: THREE.Vector3; finish: Finish },
    shape: 'sheet' | 'down' | 'up' = 'sheet',
    /** Leaves holes: called with the middle of every triangle. */
    keep?: (row: number, column: number) => boolean,
  ) {
    const rows = this.reduce(fullRows, 9);
    const columns = this.reduce(fullColumns, 8);
    const first = this.positions.length / 3;
    const width = shape !== 'sheet' ? columns : columns + 1;

    for (let row = 0; row <= rows; row++) {
      for (let column = 0; column < width; column++) {
        const { point, finish } = pointAt(row / rows, column / columns);
        this.addPoint(point, finish);
      }
    }

    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const a = first + row * width + column;
        const b = first + row * width + ((column + 1) % width);
        const near = !keep || keep((row + 1 / 3) / rows, (column + 1 / 3) / columns);
        const far = !keep || keep((row + 2 / 3) / rows, (column + 2 / 3) / columns);
        if (shape === 'up') {
          if (near) this.indices.push(a, a + width, b);
          if (far) this.indices.push(b, a + width, b + width);
        } else {
          if (near) this.indices.push(a, b, a + width);
          if (far) this.indices.push(b, b + width, a + width);
        }
      }
    }
  }

  /** A round branch through the given rings, closed with a soft tip. */
  addTube(rings: Ring[], fullSides: number) {
    const sides = this.reduce(fullSides, 3);
    const tangent = new THREE.Vector3();
    const across = new THREE.Vector3();
    const upward = new THREE.Vector3();
    const first = this.positions.length / 3;

    rings.forEach((ring, index) => {
      const before = rings[Math.max(0, index - 1)].center;
      const after = rings[Math.min(rings.length - 1, index + 1)].center;
      tangent.subVectors(after, before).normalize();
      // Any steady direction works as long as it is not along the branch.
      across.set(0, 0, 1);
      if (Math.abs(tangent.z) > 0.9) across.set(1, 0, 0);
      upward.crossVectors(across, tangent).normalize();
      across.crossVectors(tangent, upward).normalize();

      for (let side = 0; side < sides; side++) {
        const angle = (side / sides) * Math.PI * 2;
        this.addPoint(
          ring.center
            .clone()
            .addScaledVector(upward, Math.cos(angle) * ring.radius)
            .addScaledVector(across, Math.sin(angle) * ring.radius),
          ring.finish,
        );
      }
    });

    for (let ring = 0; ring < rings.length - 1; ring++) {
      for (let side = 0; side < sides; side++) {
        const a = first + ring * sides + side;
        const b = first + ring * sides + ((side + 1) % sides);
        this.indices.push(a, b, a + sides, b, b + sides, a + sides);
      }
    }

    const last = rings[rings.length - 1];
    const tip = this.addPoint(
      last.center.clone().addScaledVector(tangent, last.radius * 0.8),
      last.finish,
    );
    const start = first + (rings.length - 1) * sides;
    for (let side = 0; side < sides; side++) {
      this.indices.push(start + side, start + ((side + 1) % sides), tip);
    }
  }

  /** Copies another object into this one, moved, turned and resized. */
  addObject(other: MeshBuilder, transform: THREE.Matrix4) {
    const first = this.positions.length / 3;
    const size = transform.getMaxScaleOnAxis();
    const point = new THREE.Vector3();
    // Loops, because spreading long arrays into push() can overflow the stack.
    for (let index = 0; index < other.positions.length; index += 3) {
      point.fromArray(other.positions, index).applyMatrix4(transform);
      this.positions.push(point.x, point.y, point.z);
    }
    for (const value of other.colors) this.colors.push(value);
    other.motion.forEach((value, index) => {
      this.motion.push(index % 4 === 0 ? value * size : value);
    });
    for (const index of other.indices) this.indices.push(index + first);
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('motion', new THREE.Float32BufferAttribute(this.motion, 4));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    return geometry;
  }
}
