/**
 * Two banks of sand behind the tank floor, seen through more and more water.
 *
 * They are drawn on the screen by createBackground.ts, like the sand in front.
 * The numbers here also place the scenery that stands on them.
 */
const NEAR_BANK = { height: 0.25, wave: 0.05, stretch: 1.6, seed: 4.7 };
const FAR_BANK = { height: 0.325, wave: 0.032, stretch: 1.2, seed: 1.3 };

const RIDGE_WAVES = [
  [0.5, 1.7, 1],
  [0.28, 3.9, 2.3],
  [0.14, 8.3, 4.1],
  [0.05, 21, 1.7],
] as const;

function ridge(x: number, seed: number): number {
  return RIDGE_WAVES.reduce(
    (sum, [size, pace, shift]) => sum + size * Math.sin(x * pace + seed * shift),
    0,
  );
}

const bankHeight = ({ height, wave, stretch, seed }: typeof NEAR_BANK, x: number) =>
  height + wave * ridge(x * stretch, seed);

/**
 * Height of the bank's top above the lower edge of the screen, from 0 to 1.
 * x is 0 in the middle, and the screen is as wide as its aspect ratio.
 */
export const getNearBankHeight = (x: number) => bankHeight(NEAR_BANK, x);
export const getFarBankHeight = (x: number) => bankHeight(FAR_BANK, x);

const glsl = (value: number) => value.toFixed(4);
const bankGlsl = (name: string, { height, wave, stretch, seed }: typeof NEAR_BANK) =>
  `float ${name}(float x) { return ${glsl(height)} + ${glsl(wave)} * ridge(x * ${glsl(stretch)}, ${glsl(seed)}); }`;

export const FAR_GROUND_GLSL = `
  float ridge(float x, float seed) {
    return ${RIDGE_WAVES.map(
      ([size, pace, shift]) => `${glsl(size)} * sin(x * ${glsl(pace)} + seed * ${glsl(shift)})`,
    ).join(' + ')};
  }
  ${bankGlsl('nearBank', NEAR_BANK)}
  ${bankGlsl('farBank', FAR_BANK)}
`;
