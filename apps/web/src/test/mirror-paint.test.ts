import { describe, expect, it } from 'vitest';
import { mirrorPaintPoint } from '../components/Fish3D/mirrorPaintPoint';

const canvas = { width: 1024, height: 512 };

describe('painting both sides of a 3D fish', () => {
  it('mirrors a point and returns to it when mirrored twice', () => {
    const point = { x: 200, y: 130, u: 200 / 1024 };
    for (const direction of ['horizontal', 'vertical'] as const) {
      const other = mirrorPaintPoint(point, direction, canvas);
      expect(other).not.toEqual(point);
      expect(mirrorPaintPoint(other, direction, canvas)).toEqual(point);
    }
  });
});
