import { alignTemplate, type Bitmap, type TemplateAlignment } from './alignTemplate';
import { PhotoProblem } from './photoProblem';
import { getFishTemplateAssets, type FishTemplateId } from './fishTemplateRegistry';
import { msg } from '../../i18n';

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/** Reads a picture as one bit per pixel. */
async function loadBitmap(url: string, isSet: (value: number) => boolean): Promise<Bitmap> {
  const image = await loadImage(url);
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas is unavailable.');
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const data = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < data.length; i += 1) data[i] = isSet(pixels[i * 4]) ? 1 : 0;
  return { width: canvas.width, height: canvas.height, data };
}

/** Marks that are clearly darker than what is around them, such as printed lines. */
function findDarkLines(data: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const light = new Float32Array(width * height);
  const sums = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y += 1) {
    let row = 0;
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      light[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
      row += light[i];
      sums[(y + 1) * (width + 1) + x + 1] = sums[y * (width + 1) + x + 1] + row;
    }
  }
  const reach = Math.max(5, Math.round(Math.max(width, height) / 90));
  const lines = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const top = Math.max(0, y - reach) * (width + 1);
    const bottom = Math.min(height, y + reach + 1) * (width + 1);
    for (let x = 0; x < width; x += 1) {
      const left = Math.max(0, x - reach);
      const right = Math.min(width, x + reach + 1);
      const area = ((bottom - top) / (width + 1)) * (right - left);
      const mean =
        (sums[bottom + right] - sums[bottom + left] - sums[top + right] + sums[top + left]) / area;
      if (light[y * width + x] < mean - 32) lines[y * width + x] = 1;
    }
  }
  return lines;
}

/**
 * Crayon and pencil marks. A colored area that reaches the edge of the photo is
 * the table under the page, unless there is nothing else.
 */
function findColorMarks(data: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const marks = new Uint8Array(width * height);
  for (let i = 0; i < marks.length; i += 1) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const hi = Math.max(r, g, b);
    const lo = Math.min(r, g, b);
    if (hi >= 65 && hi - lo >= 38 && (hi - lo) / hi >= 0.24) marks[i] = 1;
  }

  const inside = marks.slice();
  const queue: number[] = [];
  const drop = (i: number) => {
    if (inside[i]) {
      inside[i] = 0;
      queue.push(i);
    }
  };
  for (let x = 0; x < width; x += 1) {
    drop(x);
    drop((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 1) {
    drop(y * width);
    drop(y * width + width - 1);
  }
  while (queue.length > 0) {
    const i = queue.pop()!;
    const x = i % width;
    if (x > 0) drop(i - 1);
    if (x < width - 1) drop(i + 1);
    if (i >= width) drop(i - width);
    if (i < marks.length - width) drop(i + width);
  }

  // Specks of the table's grain are left over; only solid marks count.
  const solid = new Uint8Array(marks.length);
  let left = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      if (!inside[i]) continue;
      if (inside[i - 1] && inside[i + 1] && inside[i - width] && inside[i + width]) {
        solid[i] = 1;
        left += 1;
      }
    }
  }
  return left >= marks.length * 0.002 ? solid : marks;
}

/** The typical color of the bare paper: the middle of the bright, colorless pixels. */
function paperColor(data: Uint8ClampedArray): [number, number, number] {
  const counts = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  let total = 0;
  for (let i = 0; i < data.length; i += 16) {
    const hi = Math.max(data[i], data[i + 1], data[i + 2]);
    const lo = Math.min(data[i], data[i + 1], data[i + 2]);
    if (lo < 110 || hi - lo >= 38) continue;
    for (let channel = 0; channel < 3; channel += 1) counts[channel][data[i + channel]] += 1;
    total += 1;
  }
  const middle = (histogram: Uint32Array) => {
    let seen = 0;
    for (let value = 0; value < 256; value += 1) {
      seen += histogram[value];
      if (total > 0 && seen * 2 >= total) return value;
    }
    return 255;
  };
  return [middle(counts[0]), middle(counts[1]), middle(counts[2])];
}

/**
 * Cut the colored fish out of a photo of a printed page.
 *
 * The page is matched to its template first, so a part the child left white,
 * such as the head, still belongs to the fish. Coloring just outside the lines
 * is kept too. When the page cannot be matched, only the closed colored shape
 * is used, and the scan fails explicitly if there is no plausible one.
 */
export async function processFishTemplate(file: File, id: FishTemplateId): Promise<string> {
  const assets = getFishTemplateAssets(id);
  const url = URL.createObjectURL(file);
  try {
    const [photo, outline, mask] = await Promise.all([
      loadImage(url),
      loadBitmap(assets.reference, (value) => value < 128),
      loadBitmap(assets.mask, (value) => value > 127),
    ]);
    const scale = Math.min(1, 1100 / Math.max(photo.naturalWidth, photo.naturalHeight));
    const width = Math.round(photo.naturalWidth * scale);
    const height = Math.round(photo.naturalHeight * scale);
    const source = document.createElement('canvas');
    source.width = width;
    source.height = height;
    const ctx = source.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas is unavailable.');
    ctx.drawImage(photo, 0, 0, width, height);
    const data = ctx.getImageData(0, 0, width, height).data;
    const n = width * height;

    // Colored pencil/crayon marks give the fish's rough position.
    const colorMarks = findColorMarks(data, width, height);
    let minX = width,
      minY = height,
      maxX = -1,
      maxY = -1,
      colored = 0;
    for (let i = 0; i < n; i++) {
      if (!colorMarks[i]) continue;
      const x = i % width,
        y = Math.floor(i / width);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      colored++;
    }
    if (maxX < minX || colored < n * 0.002) {
      throw new PhotoProblem(
        msg('Could not find the colored fish. Use a plain background and scan again.'),
      );
    }

    const page: TemplateAlignment | null = alignTemplate(
      { width, height, data: findDarkLines(data, width, height) },
      { width, height, data: colorMarks },
      outline,
      mask,
    );
    if (page) {
      minX = Math.min(minX, Math.max(0, Math.floor(page.bounds.minX)));
      minY = Math.min(minY, Math.max(0, Math.floor(page.bounds.minY)));
      maxX = Math.max(maxX, Math.min(width - 1, Math.ceil(page.bounds.maxX)));
      maxY = Math.max(maxY, Math.min(height - 1, Math.ceil(page.bounds.maxY)));
    }

    // Only inspect the vicinity of the drawing: furniture and page edges must
    // never become part of the silhouette.
    const fishW = maxX - minX + 1,
      fishH = maxY - minY + 1;
    const margin = Math.max(14, Math.round(Math.max(fishW, fishH) * 0.16));
    const x0 = Math.max(0, minX - margin),
      y0 = Math.max(0, minY - margin);
    const x1 = Math.min(width, maxX + margin + 1),
      y1 = Math.min(height, maxY + margin + 1);
    const w = x1 - x0,
      h = y1 - y0,
      count = w * h;
    if (w < 50 || h < 50) throw new PhotoProblem(msg('Move closer to the fish and scan again.'));

    // Ink map: dark outlines OR saturated colored marks. The white eye is
    // retained later by filling enclosed areas rather than deleting white pixels.
    const ink = new Uint8Array(count);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = ((y + y0) * width + x + x0) * 4;
        const r = data[i],
          g = data[i + 1],
          b = data[i + 2];
        const hi = Math.max(r, g, b),
          lo = Math.min(r, g, b);
        const dark = r * 0.299 + g * 0.587 + b * 0.114 < 118;
        const chromatic = hi - lo > 37 && (hi - lo) / Math.max(hi, 1) > 0.23 && hi > 65;
        ink[y * w + x] = dark || chromatic ? 1 : 0;
      }
    }

    // Morphological closing connects pencil-outline gaps of a few pixels.
    // Radius scales with the fish, not with the full camera image.
    const radius = Math.max(2, Math.min(5, Math.round(Math.min(fishW, fishH) / 140)));
    const dilated = new Uint8Array(count);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (!ink[y * w + x]) continue;
        for (let dy = -radius; dy <= radius; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= h) continue;
          for (let dx = -radius; dx <= radius; dx++) {
            const xx = x + dx;
            if (xx >= 0 && xx < w && dx * dx + dy * dy <= radius * radius) dilated[yy * w + xx] = 1;
          }
        }
      }
    const closed = new Uint8Array(count);
    for (let y = radius; y < h - radius; y++)
      for (let x = radius; x < w - radius; x++) {
        let filled = true;
        for (let dy = -radius; dy <= radius && filled; dy++) {
          for (let dx = -radius; dx <= radius; dx++) {
            if (dx * dx + dy * dy <= radius * radius && !dilated[(y + dy) * w + x + dx]) {
              filled = false;
              break;
            }
          }
        }
        if (filled) closed[y * w + x] = 1;
      }

    // Flood-fill the outside. A genuinely closed fish outline traps its interior
    // (including white eyes / uncolored regions) away from the flood.
    const outside = new Uint8Array(count);
    const queue = new Int32Array(count);
    let head = 0,
      tail = 0;
    const enqueue = (p: number) => {
      if (!closed[p] && !outside[p]) {
        outside[p] = 1;
        queue[tail++] = p;
      }
    };
    for (let x = 0; x < w; x++) {
      enqueue(x);
      enqueue((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      enqueue(y * w);
      enqueue(y * w + w - 1);
    }
    while (head < tail) {
      const p = queue[head++],
        x = p % w;
      if (x > 0) enqueue(p - 1);
      if (x < w - 1) enqueue(p + 1);
      if (p >= w) enqueue(p - w);
      if (p < count - w) enqueue(p + w);
    }

    // Largest connected foreground component only. This rejects specks and
    // loose strokes outside the fish without deleting white details inside it.
    const seen = new Uint8Array(count);
    const componentQueue = new Int32Array(count);
    let best: number[] = [];
    for (let p = 0; p < count; p++) {
      if (outside[p] || seen[p]) continue;
      let start = 0,
        end = 0;
      componentQueue[end++] = p;
      seen[p] = 1;
      const component: number[] = [];
      while (start < end) {
        const q = componentQueue[start++];
        component.push(q);
        const x = q % w;
        const visit = (v: number) => {
          if (!outside[v] && !seen[v]) {
            seen[v] = 1;
            componentQueue[end++] = v;
          }
        };
        if (x > 0) visit(q - 1);
        if (x < w - 1) visit(q + 1);
        if (q >= w) visit(q - w);
        if (q < count - w) visit(q + w);
      }
      if (component.length > best.length) best = component;
    }
    if (!page && best.length < fishW * fishH * 0.13) {
      throw new PhotoProblem(
        msg(
          'Could not isolate the fish outline. Keep the full fish in frame, use dark outlines, and try again.',
        ),
      );
    }

    const keep = new Uint8Array(count);
    if (page) {
      const onPage = new Uint8Array(count);
      for (let p = 0; p < count; p++) {
        if (page.contains((p % w) + x0 + 0.5, Math.floor(p / w) + y0 + 0.5)) onPage[p] = 1;
      }
      // Keep coloring that went a little over the lines, but nothing further away.
      const over = Math.max(3, Math.round(Math.max(fishW, fishH) * 0.03));
      const isNearPage = (p: number) => {
        const x = p % w,
          y = Math.floor(p / w);
        for (let dy = -over; dy <= over; dy += over) {
          for (let dx = -over; dx <= over; dx += over) {
            const xx = x + dx,
              yy = y + dy;
            if (xx >= 0 && yy >= 0 && xx < w && yy < h && onPage[yy * w + xx]) return true;
          }
        }
        return false;
      };
      best = [];
      for (let p = 0; p < count; p++) {
        const mark = colorMarks[(Math.floor(p / w) + y0) * width + (p % w) + x0];
        if (onPage[p] || (mark && isNearPage(p))) best.push(p);
      }
    }
    let bx0 = w,
      by0 = h,
      bx1 = -1,
      by1 = -1;
    for (const p of best) {
      keep[p] = 1;
      const x = p % w,
        y = Math.floor(p / w);
      bx0 = Math.min(bx0, x);
      by0 = Math.min(by0, y);
      bx1 = Math.max(bx1, x);
      by1 = Math.max(by1, y);
    }
    // Reject implausible extraction (usually a page edge or a large paper area).
    if (bx1 - bx0 + 1 > fishW * 1.4 || by1 - by0 + 1 > fishH * 1.5) {
      throw new PhotoProblem(
        msg('The outline includes background. Move closer, flatten the paper, and scan again.'),
      );
    }

    const pad = 5;
    bx0 = Math.max(0, bx0 - pad);
    by0 = Math.max(0, by0 - pad);
    bx1 = Math.min(w - 1, bx1 + pad);
    by1 = Math.min(h - 1, by1 + pad);
    const outW = bx1 - bx0 + 1,
      outH = by1 - by0 + 1;
    const result = document.createElement('canvas');
    result.width = outW;
    result.height = outH;
    const outCtx = result.getContext('2d');
    if (!outCtx) throw new Error('Canvas is unavailable.');
    const output = outCtx.createImageData(outW, outH);
    const paper = page ? paperColor(data) : null;
    for (let y = 0; y < outH; y++)
      for (let x = 0; x < outW; x++) {
        const sx = bx0 + x,
          sy = by0 + y;
        if (!keep[sy * w + sx]) continue;
        const from = ((sy + y0) * width + sx + x0) * 4;
        const to = (y * outW + x) * 4;
        const r = data[from],
          g = data[from + 1],
          b = data[from + 2];
        // Bare paper is gray or yellow in a photo. Show it as the white it is.
        const bare =
          paper && Math.max(r, g, b) - Math.min(r, g, b) < 38 && g > paper[1] * 0.72 ? paper : null;
        output.data[to] = bare ? (r / bare[0]) * 250 : r;
        output.data[to + 1] = bare ? (g / bare[1]) * 250 : g;
        output.data[to + 2] = bare ? (b / bare[2]) * 250 : b;
        output.data[to + 3] = 255;
      }
    outCtx.putImageData(output, 0, 0);
    return result.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}
