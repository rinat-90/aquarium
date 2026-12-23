import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { smallTexture } from '../lib/small-texture.js';

const drawing = (width: number) =>
  sharp({ create: { width, height: 100, channels: 4, background: '#ff000080' } })
    .png()
    .toBuffer();

describe('smallTexture', () => {
  it('shrinks a drawing once and keeps it see-through', async () => {
    const original = vi.fn(() => drawing(1200));
    const [first, second] = await Promise.all([
      smallTexture('wide', original),
      smallTexture('wide', original),
    ]);
    expect(original).toHaveBeenCalledTimes(1);
    expect(second).toBe(first);
    expect(await sharp(first!).metadata()).toMatchObject({
      format: 'webp',
      width: 480,
      hasAlpha: true,
    });
  });

  it('never enlarges a drawing', async () => {
    const small = await smallTexture('narrow', () => drawing(200));
    expect((await sharp(small!).metadata()).width).toBe(200);
  });

  it('tries again after a drawing was missing or broken', async () => {
    expect(await smallTexture('late', async () => null)).toBeNull();
    await expect(smallTexture('late', async () => Buffer.from('no'))).rejects.toThrow();
    expect(await smallTexture('late', () => drawing(300))).not.toBeNull();
  });
});
