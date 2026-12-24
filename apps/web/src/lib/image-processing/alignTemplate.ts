/**
 * Finds where a printed coloring page lies in a photo.
 *
 * The printed lines are matched to dark marks in the photo, so the page is
 * found even where it was left uncolored, turned a little or photographed at an
 * angle. Everything here works on plain arrays and needs no canvas.
 */

/** One byte per pixel; anything above zero is set. */
export type Bitmap = { width: number; height: number; data: Uint8Array };

/** Maps the four corners of the template to the photo: x and y for each corner. */
type Corners = number[];
/** Row by row, without the last value, which is always 1. */
type Homography = [number, number, number, number, number, number, number, number];

export type TemplateAlignment = {
  /** Whether a photo pixel belongs to the fish on the page. */
  contains: (x: number, y: number) => boolean;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
};

const GRID = 320;
/** Distances above this many grid cells all count as "no line here". */
const MAX_DISTANCE = 9;
const ON_LINE = 2;
/** Share of the printed lines that must be found in the photo. */
const MIN_LINES_FOUND = 0.72;
/** Share of the coloring that must fall inside the fish. */
const MIN_COLOR_INSIDE = 0.85;
/** Share of the coloring on each side that may be something else, such as a name. */
const STRAY_COLOR = 0.04;

function cornersToHomography(c: Corners, w: number, h: number): Homography {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = c;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const sx = x0 - x1 + x2 - x3;
  const sy = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1 || 1e-9;
  const g = (sx * dy2 - dx2 * sy) / det;
  const k = (dx1 * sy - sx * dy1) / det;
  return [
    (x1 - x0 + g * x1) / w,
    (x3 - x0 + k * x3) / h,
    x0,
    (y1 - y0 + g * y1) / w,
    (y3 - y0 + k * y3) / h,
    y0,
    g / w,
    k / h,
  ];
}

function invert([a, b, c, d, e, f, g, h]: Homography): Homography {
  const scale = a * e - b * d || 1e-9;
  return [
    (e - f * h) / scale,
    (c * h - b) / scale,
    (b * f - c * e) / scale,
    (f * g - d) / scale,
    (a - c * g) / scale,
    (c * d - a * f) / scale,
    (d * h - e * g) / scale,
    (b * g - a * h) / scale,
  ];
}

function setPixels({ width, height, data }: Bitmap, limit: number): number[] {
  const all: number[] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) if (data[y * width + x]) all.push(x, y);
  }
  const count = all.length / 2;
  if (count <= limit) return all;
  const some: number[] = [];
  for (let i = 0; i < limit; i += 1) {
    const index = Math.floor((i * count) / limit) * 2;
    some.push(all[index], all[index + 1]);
  }
  return some;
}

function boundsOf(points: number[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < points.length; i += 2) {
    minX = Math.min(minX, points[i]);
    maxX = Math.max(maxX, points[i]);
    minY = Math.min(minY, points[i + 1]);
    maxY = Math.max(maxY, points[i + 1]);
  }
  return { minX, minY, maxX, maxY };
}

/**
 * The box around the coloring without its outermost points, so that a name
 * written in crayon at the top of the sheet does not count.
 */
function mainBounds(points: number[]) {
  const middle = (axis: 0 | 1) => {
    const sorted = points.filter((_, i) => i % 2 === axis).sort((a, b) => a - b);
    const skip = Math.floor(sorted.length * STRAY_COLOR);
    return [sorted[skip], sorted[sorted.length - 1 - skip]];
  };
  const [minX, maxX] = middle(0);
  const [minY, maxY] = middle(1);
  return { minX, minY, maxX, maxY };
}

/** Distance from every cell to the nearest line, by two chamfer passes. */
function distanceToLines(lines: Uint8Array, width: number, height: number): Float32Array {
  const distance = new Float32Array(width * height).fill(MAX_DISTANCE);
  for (let i = 0; i < lines.length; i += 1) if (lines[i]) distance[i] = 0;
  const relax = (i: number, x: number, y: number, dx: number, dy: number) => {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= width || ny >= height) return;
    const next = distance[ny * width + nx] + (dx && dy ? Math.SQRT2 : 1);
    if (next < distance[i]) distance[i] = next;
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      relax(i, x, y, -1, 0);
      relax(i, x, y, -1, -1);
      relax(i, x, y, 0, -1);
      relax(i, x, y, 1, -1);
    }
  }
  for (let y = height - 1; y >= 0; y -= 1) {
    for (let x = width - 1; x >= 0; x -= 1) {
      const i = y * width + x;
      relax(i, x, y, 1, 0);
      relax(i, x, y, 1, 1);
      relax(i, x, y, 0, 1);
      relax(i, x, y, -1, 1);
    }
  }
  return distance;
}

/**
 * @param lines thin dark marks in the photo
 * @param colored crayon and pencil marks in the photo, the same size as `lines`
 * @param outline the printed lines of the template
 * @param mask the filled fish of the template, the same size as `outline`
 * @returns null when the page cannot be recognized with confidence
 */
export function alignTemplate(
  lines: Bitmap,
  colored: Bitmap,
  outline: Bitmap,
  mask: Bitmap,
): TemplateAlignment | null {
  const cell = Math.max(1, Math.max(lines.width, lines.height) / GRID);
  const gridW = Math.ceil(lines.width / cell);
  const gridH = Math.ceil(lines.height / cell);
  const gridLines = new Uint8Array(gridW * gridH);
  const gridColor = new Uint8Array(gridW * gridH);
  for (let y = 0; y < lines.height; y += 1) {
    const row = Math.floor(y / cell) * gridW;
    for (let x = 0; x < lines.width; x += 1) {
      const i = y * lines.width + x;
      if (lines.data[i]) gridLines[row + Math.floor(x / cell)] = 1;
      if (colored.data[i]) gridColor[row + Math.floor(x / cell)] = 1;
    }
  }
  const distance = distanceToLines(gridLines, gridW, gridH);

  const colorPoints = setPixels({ width: gridW, height: gridH, data: gridColor }, 500);
  const outlinePoints = setPixels(outline, 1400);
  const maskPoints = setPixels(mask, 4000);
  if (colorPoints.length < 40 || outlinePoints.length < 40) return null;

  const { width: w, height: h } = mask;

  const measure = (corners: Corners, step: number) => {
    const m = cornersToHomography(corners, w, h);
    let total = 0;
    let found = 0;
    let count = 0;
    for (let i = 0; i < outlinePoints.length; i += 2 * step) {
      const x = outlinePoints[i];
      const y = outlinePoints[i + 1];
      const z = m[6] * x + m[7] * y + 1;
      const px = Math.floor((m[0] * x + m[1] * y + m[2]) / z);
      const py = Math.floor((m[3] * x + m[4] * y + m[5]) / z);
      const off =
        px < 0 || py < 0 || px >= gridW || py >= gridH ? MAX_DISTANCE : distance[py * gridW + px];
      total += off;
      if (off <= ON_LINE) found += 1;
      count += 1;
    }
    const back = invert(m);
    let inside = 0;
    let colors = 0;
    for (let i = 0; i < colorPoints.length; i += 2 * step) {
      const x = colorPoints[i] + 0.5;
      const y = colorPoints[i + 1] + 0.5;
      const z = back[6] * x + back[7] * y + 1;
      const px = Math.floor((back[0] * x + back[1] * y + back[2]) / z);
      const py = Math.floor((back[3] * x + back[4] * y + back[5]) / z);
      if (px >= 0 && py >= 0 && px < w && py < h && mask.data[py * w + px]) inside += 1;
      colors += 1;
    }
    return {
      cost: total / count / MAX_DISTANCE + 1.5 * (1 - inside / colors),
      found: found / count,
      inside: inside / colors,
    };
  };

  // Rough search. The fish must cover the coloring, so that limits its place.
  const color = mainBounds(colorPoints);
  const shape = boundsOf(maskPoints);
  const shapeW = shape.maxX - shape.minX + 1;
  const shapeH = shape.maxY - shape.minY + 1;
  const colorW = color.maxX - color.minX + 1;
  const colorH = color.maxY - color.minY + 1;
  const smallest = Math.max(colorW / shapeW, colorH / shapeH) * 0.88;
  const largest = Math.max(smallest, Math.min(gridW / shapeW, gridH / shapeH) * 1.1);
  const centerX = (shape.minX + shape.maxX) / 2;
  const centerY = (shape.minY + shape.maxY) / 2;

  const place = (scale: number, angle: number, x: number, y: number): Corners => {
    const cos = Math.cos(angle) * scale;
    const sin = Math.sin(angle) * scale;
    return [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ].flatMap(([u, v]) => [
      x + (u - centerX) * cos - (v - centerY) * sin,
      y + (u - centerX) * sin + (v - centerY) * cos,
    ]);
  };

  let best: { corners: Corners; cost: number }[] = [];
  for (let scale = smallest; scale <= largest; scale *= 1.05) {
    const slackX = Math.max(0, shapeW * scale - colorW) / 2 + shapeW * scale * 0.07;
    const slackY = Math.max(0, shapeH * scale - colorH) / 2 + shapeH * scale * 0.07;
    const midX = (color.minX + color.maxX) / 2;
    const midY = (color.minY + color.maxY) / 2;
    for (let turn = -4; turn <= 4; turn += 1) {
      for (let dy = -slackY; dy <= slackY; dy += 5) {
        for (let dx = -slackX; dx <= slackX; dx += 5) {
          const corners = place(scale, turn * 0.06, midX + dx, midY + dy);
          const { cost } = measure(corners, 9);
          if (best.length < 12 || cost < best[best.length - 1].cost) {
            best.push({ corners, cost });
            best.sort((a, b) => a.cost - b.cost);
            best = best.slice(0, 12);
          }
        }
      }
    }
  }

  // Then move the page as a whole, and last each corner alone for perspective.
  const refine = (start: Corners): { corners: Corners; cost: number } => {
    let corners = start;
    let { cost } = measure(corners, 1);
    const moves: ((c: Corners, by: number) => Corners)[] = [
      (c, by) => c.map((v, i) => (i % 2 ? v : v + by)),
      (c, by) => c.map((v, i) => (i % 2 ? v + by : v)),
      (c, by) => {
        const mx = (c[0] + c[2] + c[4] + c[6]) / 4;
        const my = (c[1] + c[3] + c[5] + c[7]) / 4;
        return c.map((v, i) => v + (v - (i % 2 ? my : mx)) * (by / GRID) * 2);
      },
      (c, by) => {
        const mx = (c[0] + c[2] + c[4] + c[6]) / 4;
        const my = (c[1] + c[3] + c[5] + c[7]) / 4;
        const a = (by / GRID) * 2;
        return c.map((v, i) => (i % 2 ? v + (c[i - 1] - mx) * a : v - (c[i + 1] - my) * a));
      },
      ...start.map((_, corner) => (c: Corners, by: number) => {
        const next = c.slice();
        next[corner] += by;
        return next;
      }),
    ];
    for (let by = 4; by >= 0.25; by /= 2) {
      for (let round = 0; round < 12; round += 1) {
        let improved = false;
        for (const move of moves) {
          for (const signed of [by, -by]) {
            const next = move(corners, signed);
            const result = measure(next, 1);
            if (result.cost < cost - 1e-6) {
              corners = next;
              cost = result.cost;
              improved = true;
            }
          }
        }
        if (!improved) break;
      }
    }
    return { corners, cost };
  };

  const winner = best.map(({ corners }) => refine(corners)).sort((a, b) => a.cost - b.cost)[0];
  if (!winner) return null;
  const { found, inside } = measure(winner.corners, 1);
  if (found < MIN_LINES_FOUND || inside < MIN_COLOR_INSIDE) return null;

  const forward = cornersToHomography(
    winner.corners.map((v) => v * cell),
    w,
    h,
  );
  const back = invert(forward);
  const placed: number[] = [];
  for (let i = 0; i < maskPoints.length; i += 2) {
    const x = maskPoints[i];
    const y = maskPoints[i + 1];
    const z = forward[6] * x + forward[7] * y + 1;
    placed.push(
      (forward[0] * x + forward[1] * y + forward[2]) / z,
      (forward[3] * x + forward[4] * y + forward[5]) / z,
    );
  }
  return {
    bounds: boundsOf(placed),
    contains: (x, y) => {
      const z = back[6] * x + back[7] * y + 1;
      const px = Math.floor((back[0] * x + back[1] * y + back[2]) / z);
      const py = Math.floor((back[3] * x + back[4] * y + back[5]) / z);
      return px >= 0 && py >= 0 && px < w && py < h && mask.data[py * w + px] > 0;
    },
  };
}
