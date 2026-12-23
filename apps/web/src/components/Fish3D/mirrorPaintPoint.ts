import type { Fish3DModel } from './createFish3DModel';

export type PaintPoint = {
  x: number;
  y: number;
  u: number;
};

/** The same spot of the paint canvas on the other side of the fish. */
export function mirrorPaintPoint(
  point: PaintPoint,
  direction: Fish3DModel['mirrorPaint'],
  canvas: { width: number; height: number },
): PaintPoint {
  return direction === 'horizontal'
    ? { x: canvas.width - point.x, y: point.y, u: 1 - point.u }
    : { x: point.x, y: canvas.height - point.y, u: point.u };
}
