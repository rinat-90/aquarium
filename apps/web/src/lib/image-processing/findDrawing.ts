/**
 * Finds a child's drawing in a photo of a sheet of paper.
 *
 * First the sheet is separated from the table, then every mark is compared with
 * the bare paper around it, so shadows and warm light do not count as marks.
 * Everything here works on plain arrays and needs no canvas.
 */

export type Photo = { width: number; height: number; data: Uint8ClampedArray };

export type FoundDrawing = {
  x: number;
  y: number;
  width: number;
  height: number;
  /** RGBA. The paper is shown as white; everything outside the drawing is transparent. */
  data: Uint8ClampedArray<ArrayBuffer>;
};

type Point = [number, number];
type Grid = {
  width: number;
  height: number;
  /** Photo pixels per cell. */
  cell: number;
  r: Float32Array;
  g: Float32Array;
  b: Float32Array;
};

const GRID = 360;
/** Neighboring cells that differ more than this are on two sides of an edge. */
const EDGE = 0.055;
/** A soft shadow changes the light by less than this between neighboring cells. */
const SOFT_EDGE = 0.12;
/** A closed line this close to a four-sided figure is the edge of the sheet. */
const SHEET_FIT = 0.85;

const luma = (r: number, g: number, b: number) => r * 0.299 + g * 0.587 + b * 0.114;

function shrink({ width, height, data }: Photo): Grid {
  const cell = Math.max(1, Math.max(width, height) / GRID);
  const w = Math.ceil(width / cell);
  const h = Math.ceil(height / cell);
  const r = new Float32Array(w * h);
  const g = new Float32Array(w * h);
  const b = new Float32Array(w * h);
  const counts = new Uint32Array(w * h);
  for (let y = 0; y < height; y += 1) {
    const row = Math.floor(y / cell) * w;
    for (let x = 0; x < width; x += 1) {
      const to = row + Math.floor(x / cell);
      const from = (y * width + x) * 4;
      r[to] += data[from];
      g[to] += data[from + 1];
      b[to] += data[from + 2];
      counts[to] += 1;
    }
  }
  for (let i = 0; i < counts.length; i += 1) {
    r[i] /= counts[i];
    g[i] /= counts[i];
    b[i] /= counts[i];
  }
  return { width: w, height: h, cell, r, g, b };
}

/** Averages every value with its neighbors up to `reach` cells away. */
function blur(values: Float32Array, width: number, height: number, reach: number): Float32Array {
  const across = new Float32Array(values.length);
  const result = new Float32Array(values.length);
  const pass = (
    from: Float32Array,
    to: Float32Array,
    lines: number,
    length: number,
    lineStep: number,
    step: number,
  ) => {
    for (let line = 0; line < lines; line += 1) {
      const start = line * lineStep;
      let sum = 0;
      let count = 0;
      for (let i = 0; i < Math.min(reach, length); i += 1) {
        sum += from[start + i * step];
        count += 1;
      }
      for (let i = 0; i < length; i += 1) {
        if (i + reach < length) {
          sum += from[start + (i + reach) * step];
          count += 1;
        }
        if (i - reach - 1 >= 0) {
          sum -= from[start + (i - reach - 1) * step];
          count -= 1;
        }
        to[start + i * step] = sum / count;
      }
    }
  };
  pass(values, across, height, width, width, 1);
  pass(across, result, width, height, 1, width);
  return result;
}

type Sheet = {
  /** The outline of the sheet, in grid cells. */
  hull: Point[];
  /** Cells that show bare paper. */
  bare: Uint8Array;
};

type Regions = { labels: Int32Array; sizes: number[] };

/** Numbers the connected groups of set cells from 1; 0 is "not set". */
function connect(set: Uint8Array, width: number): Regions {
  const labels = new Int32Array(set.length);
  const sizes = [0];
  const queue = new Int32Array(set.length);
  for (let start = 0; start < set.length; start += 1) {
    if (!set[start] || labels[start]) continue;
    const label = sizes.length;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    labels[start] = label;
    while (head < tail) {
      const i = queue[head++];
      const x = i % width;
      const visit = (next: number) => {
        if (!set[next] || labels[next]) return;
        labels[next] = label;
        queue[tail++] = next;
      };
      if (x > 0) visit(i - 1);
      if (x < width - 1) visit(i + 1);
      if (i >= width) visit(i - width);
      if (i < set.length - width) visit(i + width);
    }
    sizes.push(tail);
  }
  return { labels, sizes };
}

/** Fills everything that the set cells enclose. */
function fillHoles(set: Uint8Array, width: number, height: number): Uint8Array {
  const filled = new Uint8Array(set.length).fill(1);
  const queue = new Int32Array(set.length);
  let head = 0;
  let tail = 0;
  const visit = (i: number) => {
    if (set[i] || !filled[i]) return;
    filled[i] = 0;
    queue[tail++] = i;
  };
  for (let x = 0; x < width; x += 1) {
    visit(x);
    visit((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 1) {
    visit(y * width);
    visit(y * width + width - 1);
  }
  while (head < tail) {
    const i = queue[head++];
    const x = i % width;
    if (x > 0) visit(i - 1);
    if (x < width - 1) visit(i + 1);
    if (i >= width) visit(i - width);
    if (i < set.length - width) visit(i + width);
  }
  return filled;
}

/** Distance from every cell to the nearest set cell, by two chamfer passes. */
function distanceTo(set: Uint8Array, width: number, height: number): Float32Array {
  const far = width + height;
  const distance = new Float32Array(set.length);
  for (let i = 0; i < set.length; i += 1) distance[i] = set[i] ? 0 : far;
  const diagonal = Math.SQRT2;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      let d = distance[i];
      if (x > 0) d = Math.min(d, distance[i - 1] + 1);
      if (y > 0) {
        d = Math.min(d, distance[i - width] + 1);
        if (x > 0) d = Math.min(d, distance[i - width - 1] + diagonal);
        if (x < width - 1) d = Math.min(d, distance[i - width + 1] + diagonal);
      }
      distance[i] = d;
    }
  }
  for (let y = height - 1; y >= 0; y -= 1) {
    for (let x = width - 1; x >= 0; x -= 1) {
      const i = y * width + x;
      let d = distance[i];
      if (x < width - 1) d = Math.min(d, distance[i + 1] + 1);
      if (y < height - 1) {
        d = Math.min(d, distance[i + width] + 1);
        if (x < width - 1) d = Math.min(d, distance[i + width + 1] + diagonal);
        if (x > 0) d = Math.min(d, distance[i + width - 1] + diagonal);
      }
      distance[i] = d;
    }
  }
  return distance;
}

/** Joins set cells that are up to twice `reach` apart, without growing the outside. */
function closer(set: Uint8Array, width: number, height: number, maxReach: number) {
  // The margin keeps shapes at the border from sticking to it.
  const pad = Math.ceil(maxReach) + 1;
  const w = width + pad * 2;
  const h = height + pad * 2;
  const padded = new Uint8Array(w * h);
  for (let y = 0; y < height; y += 1) {
    padded.set(set.subarray(y * width, (y + 1) * width), (y + pad) * w + pad);
  }
  const near = distanceTo(padded, w, h);
  return (reach: number): Uint8Array => {
    const away = new Uint8Array(near.length);
    for (let i = 0; i < near.length; i += 1) away[i] = near[i] > reach ? 1 : 0;
    const back = distanceTo(away, w, h);
    const result = new Uint8Array(set.length);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = y * width + x;
        if (set[i] || back[(y + pad) * w + x + pad] > reach) result[i] = 1;
      }
    }
    return result;
  };
}

const close = (set: Uint8Array, width: number, height: number, reach: number) =>
  closer(set, width, height, reach)(reach);

const cross = (o: Point, a: Point, b: Point) =>
  (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

function hullOf(set: (i: number) => boolean, width: number, height: number): Point[] {
  // Only the ends of each row can be on the hull. Cells count as squares.
  const points: Point[] = [];
  for (let y = 0; y < height; y += 1) {
    let first = -1;
    let last = -1;
    for (let x = 0; x < width; x += 1) {
      if (!set(y * width + x)) continue;
      if (first < 0) first = x;
      last = x;
    }
    if (first >= 0) points.push([first, y], [first, y + 1], [last + 1, y], [last + 1, y + 1]);
  }
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Point[]) => {
    const chain: Point[] = [];
    for (const point of list) {
      while (
        chain.length > 1 &&
        cross(chain[chain.length - 2], chain[chain.length - 1], point) <= 0
      )
        chain.pop();
      chain.push(point);
    }
    chain.pop();
    return chain;
  };
  return [...half(points), ...half(points.reverse())];
}

function areaOf(polygon: Point[]): number {
  let sum = 0;
  for (let i = 0; i < polygon.length; i += 1) {
    const [x0, y0] = polygon[i];
    const [x1, y1] = polygon[(i + 1) % polygon.length];
    sum += x0 * y1 - x1 * y0;
  }
  return Math.abs(sum) / 2;
}

/** Drops the corners that matter least until only four are left. */
function fourCorners(hull: Point[]): Point[] {
  const corners = hull.slice();
  while (corners.length > 4) {
    let least = 0;
    let smallest = Infinity;
    for (let i = 0; i < corners.length; i += 1) {
      const before = corners[(i + corners.length - 1) % corners.length];
      const after = corners[(i + 1) % corners.length];
      const loss = Math.abs(cross(before, corners[i], after));
      if (loss < smallest) {
        smallest = loss;
        least = i;
      }
    }
    corners.splice(least, 1);
  }
  return corners;
}

/** Marks the cells inside a convex polygon and at least `margin` from its sides. */
function insidePolygon(
  polygon: Point[],
  width: number,
  height: number,
  margin: number,
): Uint8Array {
  const inside = new Uint8Array(width * height).fill(1);
  for (let k = 0; k < polygon.length; k += 1) {
    const a = polygon[k];
    const b = polygon[(k + 1) % polygon.length];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 1e-6) continue;
    // The photo's own border is not an edge of the sheet.
    const onBorder =
      (a[0] <= 1 && b[0] <= 1) ||
      (a[1] <= 1 && b[1] <= 1) ||
      (a[0] >= width - 1 && b[0] >= width - 1) ||
      (a[1] >= height - 1 && b[1] >= height - 1);
    const needed = onBorder ? -1 : margin;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (cross(a, b, [x + 0.5, y + 0.5]) / length < needed) inside[y * width + x] = 0;
      }
    }
  }
  return inside;
}

/**
 * Finds places where the sheet may be: large, bright, colorless areas. The most
 * likely one comes first, but only the drawing on it can show which one is right.
 */
function* findSheets(grid: Grid): Generator<Sheet> {
  const { width, height } = grid;
  const r = blur(grid.r, width, height, 1);
  const g = blur(grid.g, width, height, 1);
  const b = blur(grid.b, width, height, 1);
  const n = width * height;

  const smooth = new Uint8Array(n);
  const even = new Uint8Array(n);
  const difference = (i: number, j: number) => {
    const scale = Math.max(24, (r[i] + g[i] + b[i] + r[j] + g[j] + b[j]) / 6);
    return Math.max(Math.abs(r[i] - r[j]), Math.abs(g[i] - g[j]), Math.abs(b[i] - b[j])) / scale;
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      const across = (reach: number) =>
        difference(y * width + Math.max(0, x - reach), y * width + Math.min(width - 1, x + reach));
      const down = (reach: number) =>
        difference(Math.max(0, y - reach) * width + x, Math.min(height - 1, y + reach) * width + x);
      const steps = [across, down].map((step) => {
        const near = step(1);
        if (near <= EDGE) return 'even';
        // A soft shadow keeps changing further away; the edge of a sheet does not.
        return near < SOFT_EDGE && near < step(3) * 0.45 ? 'soft' : 'sharp';
      });
      even[i] = steps.every((step) => step === 'even') ? 1 : 0;
      smooth[i] = steps.includes('sharp') ? 0 : 1;
    }
  }

  const { labels, sizes } = connect(smooth, width);
  const sums = sizes.map(() => [0, 0, 0]);
  for (let i = 0; i < n; i += 1) {
    const sum = sums[labels[i]];
    sum[0] += r[i];
    sum[1] += g[i];
    sum[2] += b[i];
  }
  const areas = sizes
    .map((size, label) => {
      const [red, green, blue] = sums[label].map((sum) => sum / Math.max(1, size));
      const light = luma(red, green, blue);
      const high = Math.max(red, green, blue, 1);
      return {
        label,
        size,
        light,
        tint: [red / Math.max(1, light), green / Math.max(1, light), blue / Math.max(1, light)],
        color: (high - Math.min(red, green, blue)) / high,
      };
    })
    .filter(({ label, size }) => label > 0 && size >= n * 0.004)
    .sort((a, c) => c.size - a.size)
    .slice(0, 16);

  const measure = (labelsIn: Set<number>) => {
    const hull = hullOf((i) => labelsIn.has(labels[i]), width, height);
    const set = new Uint8Array(n);
    for (let i = 0; i < n; i += 1) if (labelsIn.has(labels[i])) set[i] = 1;
    const filled = fillHoles(close(set, width, height, 3), width, height);
    let area = 0;
    for (const value of filled) area += value;
    return { hull, filled, solid: area / Math.max(1, areaOf(hull)) };
  };
  const shareInside = (label: number, filled: Uint8Array) => {
    let inside = 0;
    for (let i = 0; i < n; i += 1) if (labels[i] === label && filled[i]) inside += 1;
    return inside / sizes[label];
  };
  /** Whether the light is the same on both sides of the line around an area. */
  const continues = (label: number, chosen: Set<number>) => {
    let same = 0;
    let all = 0;
    const compare = (i: number, j: number) => {
      if (
        labels[i] !== label ? labels[j] !== label || !chosen.has(labels[i]) : !chosen.has(labels[j])
      )
        return;
      all += 1;
      if (difference(i, j) < 0.08) same += 1;
    };
    for (let y = 0; y < height - 6; y += 1) {
      for (let x = 0; x < width - 6; x += 1) {
        const i = y * width + x;
        compare(i, i + 6);
        compare(i, i + 6 * width);
      }
    }
    return all > 0 && same >= all * 0.12;
  };
  // Cells next to a mark can look like a soft shadow, so those must be well inside.
  const toBlocked = distanceTo(
    smooth.map((value) => 1 - value),
    width,
    height,
  );

  /** Every step from one area to the largest sheet that it can be a part of. */
  const grow = (seed: (typeof areas)[number]): Sheet[] => {
    const chosen = new Set([seed.label]);
    const describe = (hull: Point[]): Sheet => {
      const bare = new Uint8Array(n);
      for (let i = 0; i < n; i += 1) {
        if (!chosen.has(labels[i]) || (!even[i] && toBlocked[i] <= 2)) continue;
        // Pale crayon can blend into the paper; its color gives it away.
        const light = Math.max(1, luma(r[i], g[i], b[i]));
        const tint = [r[i] / light, g[i] / light, b[i] / light];
        if (tint.every((value, k) => Math.abs(value - seed.tint[k]) <= 0.06)) bare[i] = 1;
      }
      return { hull, bare };
    };

    let sheet = measure(chosen);
    const steps: Sheet[] = [];
    const queue = areas.filter((area) => {
      const tint = Math.max(...area.tint.map((value, k) => Math.abs(value - seed.tint[k])));
      const light = area.light / seed.light;
      return area !== seed && tint <= 0.07 && light >= 0.42 && light <= 1.25;
    });
    // A shadow or the drawing itself can split the sheet into several areas.
    while (queue.length > 0) {
      let best = -1;
      let grown = sheet;
      queue.forEach((area, index) => {
        // Gray pencil shading inside the drawing is darker than the paper around it.
        const enclosed = shareInside(area.label, sheet.filled) > 0.9;
        if (enclosed && area.light < seed.light * 0.9 && !continues(area.label, chosen)) return;
        const joined = measure(new Set([...chosen, area.label]));
        if (joined.solid < Math.min(0.88, sheet.solid)) return;
        if (best >= 0 && joined.solid <= grown.solid) return;
        best = index;
        grown = joined;
      });
      if (best < 0) break;
      if (areaOf(grown.hull) > areaOf(sheet.hull) * 1.03) steps.push(describe(sheet.hull));
      chosen.add(queue[best].label);
      queue.splice(best, 1);
      sheet = grown;
    }
    steps.push(describe(sheet.hull));
    return steps.reverse();
  };

  const score = ({ size, light, color }: (typeof areas)[number]) =>
    Math.sqrt(size) * light ** 2 * (1 - color);
  const seeds = [...areas].sort((a, c) => score(c) - score(a)).slice(0, 4);
  const known: number[] = [];
  for (const seed of seeds) {
    for (const sheet of grow(seed)) {
      const area = areaOf(sheet.hull);
      if (area < n * 0.05 || known.some((other) => Math.abs(other - area) < area * 0.02)) continue;
      known.push(area);
      yield sheet;
    }
  }
}

/** The color of the bare paper everywhere, also under the drawing. */
function paperUnder(grid: Grid, bare: Uint8Array): [Float32Array, Float32Array, Float32Array] {
  const { width, height } = grid;
  const fill = (values: Float32Array) => {
    const result = values.slice();
    const known = bare.slice();
    for (let reach = 2; known.includes(0) && reach < width + height; reach *= 2) {
      const weight = new Float32Array(values.length);
      const sum = new Float32Array(values.length);
      for (let i = 0; i < values.length; i += 1) {
        weight[i] = bare[i];
        sum[i] = bare[i] ? values[i] : 0;
      }
      const weights = blur(weight, width, height, reach);
      const averages = blur(sum, width, height, reach);
      for (let i = 0; i < values.length; i += 1) {
        if (known[i] || weights[i] < 0.12) continue;
        result[i] = averages[i] / weights[i];
        known[i] = 1;
      }
    }
    return blur(result, width, height, 1);
  };
  return [fill(grid.r), fill(grid.g), fill(grid.b)];
}

/** How strongly each photo pixel differs from the bare paper, and its color under white light. */
function compareWithPaper(photo: Photo, grid: Grid, bare: Uint8Array) {
  const { width, height, data } = photo;
  const paper = paperUnder(grid, bare);
  const n = width * height;
  const channels = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let y = 0; y < height; y += 1) {
    const gy = Math.max(0, Math.min(grid.height - 1, (y + 0.5) / grid.cell - 0.5));
    const y0 = Math.floor(gy);
    const y1 = Math.min(grid.height - 1, y0 + 1);
    for (let x = 0; x < width; x += 1) {
      const gx = Math.max(0, Math.min(grid.width - 1, (x + 0.5) / grid.cell - 0.5));
      const x0 = Math.floor(gx);
      const x1 = Math.min(grid.width - 1, x0 + 1);
      const fx = gx - x0;
      const fy = gy - y0;
      const i = y * width + x;
      for (let channel = 0; channel < 3; channel += 1) {
        const values = paper[channel];
        const top = values[y0 * grid.width + x0] * (1 - fx) + values[y0 * grid.width + x1] * fx;
        const low = values[y1 * grid.width + x0] * (1 - fx) + values[y1 * grid.width + x1] * fx;
        channels[channel][i] = data[i * 4 + channel] / Math.max(8, top * (1 - fy) + low * fy);
      }
    }
  }
  // Photos keep color less sharp than light, so color is compared after smoothing.
  const [r, g, b] = channels.map((channel) => blur(channel, width, height, 1));
  const strength = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const dark = 1 - luma(channels[0][i], channels[1][i], channels[2][i]);
    const color = Math.max(r[i], g[i], b[i]) - Math.min(r[i], g[i], b[i]);
    strength[i] = Math.max(dark, color * 1.1);
  }
  return { strength, channels };
}

/** Marks clearly stronger than the grain and the printed lines of the paper. */
function findMarks(
  strength: Float32Array,
  width: number,
  height: number,
  isPaper: (x: number, y: number) => boolean,
  inSheet: (x: number, y: number) => boolean,
): Uint8Array {
  const histogram = new Uint32Array(256);
  let total = 0;
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (!isPaper(x, y)) continue;
      histogram[Math.max(0, Math.min(255, Math.round(strength[y * width + x] * 255)))] += 1;
      total += 1;
    }
  }
  let seen = 0;
  let grain = 0;
  while (grain < 255 && seen + histogram[grain] < total * 0.985) seen += histogram[grain++];
  const weak = Math.max(0.09, Math.min(0.3, (grain / 255) * 1.1));
  const strong = Math.min(weak * 1.6, weak + 0.1);

  const set = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      if (strength[i] > weak && inSheet(x, y)) set[i] = 1;
    }
  }
  // Faint marks count only where they continue a clear one.
  const { labels, sizes } = connect(set, width);
  const clear = new Uint32Array(sizes.length);
  for (let i = 0; i < set.length; i += 1) if (set[i] && strength[i] > strong) clear[labels[i]] += 1;
  for (let i = 0; i < set.length; i += 1) {
    if (set[i] && (clear[labels[i]] < 3 || sizes[labels[i]] < 12)) set[i] = 0;
  }
  return set;
}

type Shape = { filled: Uint8Array; area: number };

/** The largest figure drawn with these joined marks, with the fins and tail next to it. */
function largestFigure(marks: Uint8Array, width: number, height: number): Shape {
  const filled = fillHoles(marks, width, height);
  const { labels, sizes } = connect(filled, width);
  let main = 0;
  for (let label = 1; label < sizes.length; label += 1) {
    if (main === 0 || sizes[label] > sizes[main]) main = label;
  }
  const figure = new Uint8Array(filled.length);
  if (main === 0) return { filled: figure, area: 0 };
  for (let i = 0; i < filled.length; i += 1) figure[i] = labels[i] === main ? 1 : 0;

  const distance = distanceTo(figure, width, height);
  const near = Math.max(6, Math.sqrt(sizes[main]) * 0.06);
  const touching = new Set([main]);
  for (let i = 0; i < filled.length; i += 1) {
    const share = sizes[labels[i]] / sizes[main];
    // A big part, such as the head in front of a white stripe, may be further away.
    if (labels[i] && share >= 0.004 && distance[i] <= (share > 0.15 ? near * 3 : near))
      touching.add(labels[i]);
  }
  for (let i = 0; i < filled.length; i += 1) figure[i] = touching.has(labels[i]) ? 1 : 0;
  let area = 0;
  for (const value of figure) area += value;
  return { filled: figure, area };
}

/** Adds what lies between the parts of a figure, such as a white stripe across a painted fish. */
function withStripes({ filled, area }: Shape, width: number, height: number): Uint8Array {
  const joined = close(filled, width, height, Math.sqrt(area) * 0.1);
  for (let i = 0; i < joined.length; i += 1) if (filled[i]) joined[i] = 0;
  const { labels, sizes } = connect(joined, width);
  return filled.map((value, i) =>
    value || (sizes[labels[i]] > area * 0.015 && joined[i]) ? 1 : 0,
  );
}

/** Replaces every cell with the lightest one around it, which wipes out thin lines. */
function withoutLines(grid: Grid): Grid {
  const { width, height } = grid;
  const result = { ...grid, r: grid.r.slice(), g: grid.g.slice(), b: grid.b.slice() };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let best = -1;
      let from = 0;
      for (let ny = Math.max(0, y - 2); ny <= Math.min(height - 1, y + 2); ny += 1) {
        for (let nx = Math.max(0, x - 2); nx <= Math.min(width - 1, x + 2); nx += 1) {
          const i = ny * width + nx;
          const light = luma(grid.r[i], grid.g[i], grid.b[i]);
          if (light > best) {
            best = light;
            from = i;
          }
        }
      }
      const to = y * width + x;
      result.r[to] = grid.r[from];
      result.g[to] = grid.g[from];
      result.b[to] = grid.b[from];
    }
  }
  return result;
}

/** Half the size, for trying out several sheets quickly. */
function halve({ width, height, data }: Photo): Photo {
  const w = Math.floor(width / 2);
  const h = Math.floor(height / 2);
  const half = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const from = (y * 2 * width + x * 2) * 4;
      for (let channel = 0; channel < 4; channel += 1) {
        const i = from + channel;
        half[(y * w + x) * 4 + channel] =
          (data[i] + data[i + 4] + data[i + width * 4] + data[i + width * 4 + 4]) / 4;
      }
    }
  }
  return { width: w, height: h, data: half };
}

/** A figure that runs along the edge of the sheet this much is not likely to be a drawing. */
const LIKELY_CUT_OFF = 0.12;
/** With this much along the edge it is the table or a shadow, not a drawing. */
const MAX_CUT_OFF = 1.2;

/** The widest gap in an outline, as a share of the photo's longer side. */
const MAX_GAP = 0.09;
/** Unusual photos can suggest many places for the sheet; this keeps the wait short. */
const MAX_TRIES = 8;

type Place = {
  sheet: Sheet;
  hull: Point[];
  /** Gaps this wide in the outline are closed, as a share of the photo's longer side. */
  gap: number;
  cutOff: number;
};

/** @returns null when there is no drawing with a closed outline in the photo */
export function findDrawing(photo: Photo): FoundDrawing | null {
  const { width, height } = photo;
  const grid = shrink(photo);
  const half = halve(photo);
  const halfGrid = { ...grid, cell: grid.cell / 2 };
  let best: Place | null = null;
  const search = (sheets: Iterable<Sheet>) => {
    let tries = 0;
    for (const sheet of sheets) {
      tries += 1;
      if (tries > MAX_TRIES) break;
      const place = findOnSheet(half, halfGrid, sheet);
      if (!place || (best && best.cutOff <= place.cutOff)) continue;
      best = place;
      if (place.cutOff <= LIKELY_CUT_OFF) return best;
    }
    return null;
  };
  // Close up, the lines of squared paper split the sheet into small pieces.
  const place = search(findSheets(grid)) ?? search(findSheets(withoutLines(grid))) ?? best;
  if (!place || place.cutOff > MAX_CUT_OFF) return null;

  const { strength, channels } = compareWithPaper(photo, grid, place.sheet.bare);
  const { marks } = marksOnSheet(photo, grid, place.sheet, place.hull, strength);
  const gap = Math.max(width, height) * place.gap * 1.2;
  const shape = largestFigure(close(marks, width, height, gap), width, height);
  if (shape.area === 0) return null;
  return cut(withStripes(shape, width, height), channels, width, height);
}

function marksOnSheet(
  { width, height }: Photo,
  grid: Grid,
  sheet: Sheet,
  hull: Point[],
  strength: Float32Array,
) {
  const cellAt = (x: number, y: number) =>
    Math.floor(y / grid.cell) * grid.width + Math.floor(x / grid.cell);
  const inside = insidePolygon(hull, grid.width, grid.height, grid.width * 0.012);
  const isInside = (x: number, y: number) => inside[cellAt(x, y)] > 0;
  const isPaper = (x: number, y: number) => sheet.bare[cellAt(x, y)] > 0 && isInside(x, y);
  const marks = findMarks(strength, width, height, isPaper, isInside);

  // Straight lines at the edge of the search area are the edge of the sheet.
  const { labels, sizes } = connect(marks, width);
  const atEdge = new Set<number>();
  for (let i = 0; i < marks.length; i += 1) {
    if (!marks[i] || atEdge.has(labels[i]) || sizes[labels[i]] < 20) continue;
    const x = i % width;
    const y = Math.floor(i / width);
    const near = [
      [x - 3, y],
      [x + 3, y],
      [x, y - 3],
      [x, y + 3],
    ];
    if (near.some(([a, b]) => a < 0 || b < 0 || a >= width || b >= height || !isInside(a, b)))
      atEdge.add(labels[i]);
  }
  for (const label of atEdge) {
    const hull = hullOf((i) => labels[i] === label, width, height);
    let longest = 0;
    for (const a of hull) {
      for (const b of hull) longest = Math.max(longest, Math.hypot(a[0] - b[0], a[1] - b[1]));
    }
    if (areaOf(hull) > longest * longest * 0.06) continue;
    for (let i = 0; i < marks.length; i += 1) if (labels[i] === label) marks[i] = 0;
  }
  return { marks, isInside };
}

function findOnSheet(photo: Photo, grid: Grid, sheet: Sheet): Place | null {
  const { width, height } = photo;
  const { strength } = compareWithPaper(photo, grid, sheet.bare);
  let hull = sheet.hull;
  // On a table as white as the paper only a thin line shows where the sheet
  // ends. It is found as a drawing first, and then the search goes on inside it.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { marks, isInside } = marksOnSheet(photo, grid, sheet, hull, strength);

    // Gaps in the outline are closed, but no more than it takes: an outline
    // that becomes closed makes the figure much larger at once.
    const longest = Math.max(width, height);
    const join = closer(marks, width, height, longest * MAX_GAP);
    let shape: Shape = { filled: marks, area: 0 };
    let gap = 0;
    let outline: Point[] = [];
    for (const next of [0.0025, 0.005, 0.009, 0.015, 0.023, 0.034, 0.046, 0.065, MAX_GAP]) {
      // Wide gaps are closed only while the figure is still just a line.
      if (next > 0.05 && shape.area > areaOf(outline) * 0.4) break;
      const figure = largestFigure(join(longest * next), width, height);
      if (figure.area <= shape.area * 1.6) continue;
      shape = figure;
      gap = next;
      outline = hullOf((i) => figure.filled[i] > 0, width, height);
    }
    if (shape.area < width * height * 0.004) return null;

    const isSheet =
      shape.area > width * height * 0.12 &&
      shape.area / areaOf(outline) > SHEET_FIT &&
      areaOf(fourCorners(outline)) / areaOf(outline) > SHEET_FIT;
    if (isSheet && attempt < 2) {
      hull = outline.map(([x, y]): Point => [x / grid.cell, y / grid.cell]);
      continue;
    }

    let along = 0;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (!shape.filled[y * width + x]) continue;
        const free =
          x > 1 &&
          y > 1 &&
          x < width - 2 &&
          y < height - 2 &&
          isInside(x - 2, y) &&
          isInside(x + 2, y) &&
          isInside(x, y - 2) &&
          isInside(x, y + 2);
        if (!free) along += 1;
      }
    }
    return { sheet, hull, gap, cutOff: along / 2 / Math.sqrt(shape.area) };
  }
  return null;
}

function cut(
  filled: Uint8Array,
  channels: Float32Array[],
  width: number,
  height: number,
): FoundDrawing {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let i = 0; i < filled.length; i += 1) {
    if (!filled[i]) continue;
    const x = i % width;
    const y = Math.floor(i / width);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const padding = 12;
  const x0 = Math.max(0, minX - padding);
  const y0 = Math.max(0, minY - padding);
  const w = Math.min(width, maxX + padding + 1) - x0;
  const h = Math.min(height, maxY + padding + 1) - y0;
  const cover = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) cover[y * w + x] = filled[(y + y0) * width + x + x0];
  }
  const soft = blur(cover, w, h, 1);
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      const from = (y + y0) * width + x + x0;
      for (let channel = 0; channel < 3; channel += 1) {
        data[i * 4 + channel] = channels[channel][from] * 252;
      }
      data[i * 4 + 3] = soft[i] * 255;
    }
  }
  return { x: x0, y: y0, width: w, height: h, data };
}
