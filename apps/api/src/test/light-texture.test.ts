import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { displayTexture, smallTexture } from '../lib/light-texture.js';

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
    expect(await sharp(first!.data).metadata()).toMatchObject({
      format: 'webp',
      width: 480,
      hasAlpha: true,
    });
  });

  it('never enlarges a drawing', async () => {
    const small = await smallTexture('narrow', () => drawing(200));
    expect((await sharp(small!.data).metadata()).width).toBe(200);
  });

  it('tries again after a drawing was missing or broken', async () => {
    expect(await smallTexture('late', async () => null)).toBeNull();
    await expect(smallTexture('late', async () => Buffer.from('no'))).rejects.toThrow();
    expect(await smallTexture('late', () => drawing(300))).not.toBeNull();
  });
});

describe('displayTexture', () => {
  it('keeps the width, height and transparency of a colored drawing', async () => {
    const width = 600;
    const height = 400;
    const pixels = Buffer.alloc(width * height * 4);
    let seed = 1;
    for (let i = 0; i < pixels.length; i += 4) {
      const x = (i / 4) % width;
      // Paper grain over a color, with an empty left half.
      seed = (seed * 48271) % 2147483647;
      const grain = seed % 23;
      pixels.set([200 + grain, 90 + grain, 40 + grain, x < width / 2 ? 0 : 255], i);
    }
    const original = await sharp(pixels, { raw: { width, height, channels: 4 } })
      .png()
      .toBuffer();

    const copy = await displayTexture('colored', async () => original);
    expect(copy!.type).toBe('image/webp');
    expect(copy!.data.length).toBeLessThan(original.length);

    const { data, info } = await sharp(copy!.data).raw().toBuffer({ resolveWithObject: true });
    expect(info).toMatchObject({ width, height, channels: 4 });
    expect(data[3]).toBe(0);
    expect(data[(width - 1) * 4 + 3]).toBe(255);
  });

  it('keeps the original when that is already smaller', async () => {
    // Hard repeating edges suit PNG far better.
    const pixels = Buffer.from(
      Array.from({ length: 256 * 256 }, (_, i) => ((i ^ (i >> 8)) & 1 ? 255 : 0)),
    );
    const original = await sharp(pixels, { raw: { width: 256, height: 256, channels: 1 } })
      .png()
      .toBuffer();
    const copy = await displayTexture('flat', async () => original);
    expect(copy).toEqual({ data: original, type: 'image/png' });
  });

  it('does not unpack a picture that is far too large', async () => {
    const huge = await sharp({
      create: { width: 8000, height: 4000, channels: 3, background: '#fff' },
    })
      .png()
      .toBuffer();
    await expect(displayTexture('huge', async () => huge)).rejects.toThrow();
  });
});
