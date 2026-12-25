/**
 * How finely fish are made, compared with the full detail that a preview or a
 * sharp phone screen can show. In a tank on a TV a fish is a few hundred points long.
 */
const FULL = { shape: 1, picture: 1 };
const TV = { shape: 0.65, picture: 0.5 };

let detail = FULL;

/** Set it before the first fish is made: the parts of a kind are made once and kept. */
export function setTvFishDetail(tv: boolean) {
  detail = tv ? TV : FULL;
}

/** Rows or columns of a shape. The smallest ones stay as they are. */
export const shapeSteps = (steps: number, least = 8) =>
  Math.round(steps <= least ? steps : Math.max(least, steps * detail.shape));

/** The width or height of a drawn skin or fin. */
export const pictureSize = (size: number) => Math.round(size * detail.picture);
