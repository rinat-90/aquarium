/** A finger on the water or on a fish. x and y are shares of the screen, from the top left. */
export type AquariumTouch =
  { kind: 'water'; x: number; y: number } | { kind: 'fish'; fishId: string };

export type AquariumViewHandle = {
  /** Show a touch that was made on another screen. */
  touch: (touch: AquariumTouch) => void;
};
