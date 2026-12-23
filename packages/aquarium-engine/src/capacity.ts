/** Space in one aquarium. A fish of size 1 takes one unit. */
export const AQUARIUM_CAPACITY = 30;

export const fishSpace = (size: number) => size * size;

/** Whether fish of these sizes fit together, allowing for rounding of decimals. */
export const fitsInAquarium = (sizes: number[]) =>
  sizes.reduce((total, size) => total + fishSpace(size), 0) <= AQUARIUM_CAPACITY + 0.0001;
