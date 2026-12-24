import { makeCanvas, waxTile } from './textures';

/** Millimeters on a sheet of A4 paper. */
export const PAPER = { width: 297, height: 210 };
const PIXELS_PER_MM = 8;

type Point = [number, number];
export type CrayonColor = keyof typeof COLORS;
type Stroke = {
  color: CrayonColor;
  width: number;
  cover: number;
  points: Point[];
  /** Goes around the eye. */
  sparesEye?: boolean;
};

export const COLORS = {
  navy: '#26368f',
  orange: '#f58a1f',
  pink: '#ec4c9c',
  blue: '#3a86dd',
  red: '#d8392f',
  green: '#3f9f56',
};

/** A curve through the points, with the small shake of a child's hand. */
function curve(points: Point[], shake = 0.7): Point[] {
  const result: Point[] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[Math.max(0, i - 1)];
    const b = points[i];
    const c = points[i + 1];
    const d = points[Math.min(points.length - 1, i + 2)];
    const steps = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 1.2));
    for (let step = 0; step < steps; step += 1) {
      const t = step / steps;
      const at = (k: 0 | 1) =>
        0.5 *
        (2 * b[k] +
          (c[k] - a[k]) * t +
          (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
          (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
      result.push([at(0), at(1)]);
    }
  }
  result.push(points[points.length - 1]);
  const phase = points[0][0] + points[0][1];
  return result.map(([x, y], i) => [
    x + Math.sin(i * 0.31 + phase) * shake * 0.6 + Math.sin(i * 0.83 + phase * 2) * shake * 0.3,
    y + Math.cos(i * 0.27 + phase) * shake * 0.6 + Math.sin(i * 0.71 + phase * 3) * shake * 0.3,
  ]);
}

const circle = (x: number, y: number, radius: number): Point[] =>
  curve(
    Array.from({ length: 10 }, (_, i) => {
      const angle = (i / 9) * Math.PI * 2.05 - 1.5;
      return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius * 1.05];
    }),
    0.35,
  );

function contains(shape: Point[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i, i += 1) {
    const [xi, yi] = shape[i];
    const [xj, yj] = shape[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Coloring in: one long zigzag that turns at the outline, more or less. */
function scribble(shape: Point[], angle: number, gap: number, inset: number): Point[] {
  const along: Point = [Math.cos(angle), Math.sin(angle)];
  const across: Point = [-along[1], along[0]];
  const turns: Point[] = [];
  for (let offset = -320; offset < 320; offset += gap) {
    let first: Point | null = null;
    let last: Point | null = null;
    for (let s = -320; s < 320; s += 1) {
      const p: Point = [
        148 + along[0] * s + across[0] * offset,
        105 + along[1] * s + across[1] * offset,
      ];
      if (!contains(shape, p[0], p[1])) continue;
      first ??= p;
      last = p;
    }
    if (!first || !last) continue;
    if (Math.hypot(last[0] - first[0], last[1] - first[1]) < inset * 2.4) continue;
    const slack = () => inset + Math.random() * 1.6;
    const a = slack();
    const b = slack();
    const ends: [Point, Point] = [
      [first[0] + along[0] * a, first[1] + along[1] * a],
      [last[0] - along[0] * b, last[1] - along[1] * b],
    ];
    turns.push(...(turns.length % 4 === 0 ? ends : ([ends[1], ends[0]] as const)));
  }
  const line: Point[] = [];
  for (let i = 0; i < turns.length - 1; i += 1) {
    const [a, b] = [turns[i], turns[i + 1]];
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.6));
    for (let s = 0; s < steps; s += 1) {
      const t = s / steps;
      const bow = Math.sin(t * Math.PI) * 0.9;
      line.push([a[0] + (b[0] - a[0]) * t + bow, a[1] + (b[1] - a[1]) * t - bow]);
    }
  }
  return line;
}

const BODY = curve([
  [92, 108],
  [116, 80],
  [150, 63],
  [186, 64],
  [217, 79],
  [243, 100],
  [231, 119],
  [203, 141],
  [168, 152],
  [132, 144],
  [107, 126],
  [92, 109],
]);
const TAIL = [
  ...curve([
    [93, 108],
    [72, 84],
    [44, 64],
  ]),
  ...curve([
    [44, 64],
    [54, 88],
    [56, 112],
    [51, 136],
    [43, 158],
  ]),
  ...curve([
    [43, 158],
    [70, 136],
    [93, 109],
  ]),
];
const FIN = curve([
  [137, 68],
  [143, 47],
  [160, 34],
  [183, 35],
  [196, 48],
  [201, 70],
]);

const EYE = { x: 214, y: 94, radius: 8 };

const line = (color: CrayonColor, points: Point[], width = 3.6, cover = 0.7): Stroke => ({
  color,
  width,
  cover,
  points,
});

const STROKES: Stroke[] = [
  line('navy', BODY),
  line('navy', TAIL),
  line('navy', circle(EYE.x, EYE.y, EYE.radius), 2.8),
  line('navy', circle(215.5, 95, 2), 4, 0.9),
  { ...line('orange', scribble(BODY, -1.05, 3.1, 3.4), 4.6, 0.66), sparesEye: true },
  line('pink', scribble(TAIL, 1.2, 2.9, 3), 4.4, 0.68),
  line('blue', FIN, 3.6),
  line(
    'blue',
    curve([
      [157, 62],
      [155, 50],
      [152, 43],
    ]),
    3,
  ),
  line(
    'blue',
    curve([
      [172, 61],
      [170, 47],
      [167, 37],
    ]),
    3,
  ),
  line(
    'blue',
    curve([
      [187, 63],
      [186, 51],
      [182, 40],
    ]),
    3,
  ),
  line(
    'blue',
    curve([
      [128, 77],
      [137, 95],
      [139, 118],
      [133, 141],
    ]),
    5,
    0.8,
  ),
  line(
    'blue',
    curve([
      [163, 65],
      [173, 88],
      [175, 118],
      [168, 149],
    ]),
    5,
    0.8,
  ),
  line('blue', circle(262, 78, 5), 2.6),
  line('blue', circle(272, 58, 7), 2.6),
  line('blue', circle(260, 40, 4), 2.6),
  line(
    'red',
    curve([
      [215, 119],
      [225, 119],
      [233, 111],
    ]),
    3.4,
    0.85,
  ),
  line(
    'green',
    curve([
      [62, 200],
      [57, 188],
      [65, 178],
      [61, 168],
    ]),
    4,
  ),
  line(
    'green',
    curve([
      [76, 201],
      [80, 188],
      [72, 177],
      [80, 164],
    ]),
    4,
  ),
  line(
    'green',
    curve([
      [90, 200],
      [87, 190],
      [94, 181],
    ]),
    4,
  ),
];

const strokeLength = (stroke: Stroke) =>
  stroke.points.reduce((sum, [x, y], i) => {
    if (i === 0) return 0;
    const [px, py] = stroke.points[i - 1];
    return sum + Math.hypot(x - px, y - py);
  }, 0);

export type CrayonPlace = { color: CrayonColor; x: number; y: number; down: boolean };

/** The drawing on paper. `drawUntil` can only go forward, like a real crayon. */
export function createCrayonDrawing() {
  const { canvas, context } = makeCanvas(PAPER.width * PIXELS_PER_MM, PAPER.height * PIXELS_PER_MM);
  context.fillStyle = '#fbfaf5';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.scale(PIXELS_PER_MM, PIXELS_PER_MM);
  context.lineCap = 'round';
  context.lineJoin = 'round';

  // Long scribbles go faster than careful lines, and a new color takes a moment.
  let clock = 0;
  const plan = STROKES.map((stroke, i) => {
    const pause = i === 0 ? 0 : STROKES[i - 1].color === stroke.color ? 0.09 : 0.42;
    const start = clock + pause;
    clock = start + 0.1 + strokeLength(stroke) ** 0.62 / 38;
    return { stroke, start, end: clock, done: 0, wax: null as CanvasPattern | null };
  });
  const length = clock;

  return {
    canvas,
    /** From 0, the empty sheet, to 1. */
    drawUntil(progress: number): CrayonPlace {
      const time = progress * length;
      let place: CrayonPlace | null = null;
      for (const item of plan) {
        const { stroke, start, end } = item;
        const t = Math.max(0, Math.min(1, (time - start) / (end - start)));
        const until = Math.round(t * (stroke.points.length - 1));
        if (until > item.done) {
          item.wax ??= context.createPattern(
            waxTile(COLORS[stroke.color], stroke.cover),
            'repeat',
          )!;
          item.wax.setTransform(new DOMMatrix().scale(1 / PIXELS_PER_MM));
          context.save();
          if (stroke.sparesEye) {
            const around = new Path2D();
            around.rect(0, 0, PAPER.width, PAPER.height);
            around.arc(EYE.x, EYE.y, EYE.radius, 0, Math.PI * 2);
            context.clip(around, 'evenodd');
          }
          context.strokeStyle = item.wax;
          context.lineWidth = stroke.width;
          context.beginPath();
          context.moveTo(...stroke.points[item.done]);
          for (let i = item.done + 1; i <= until; i += 1) context.lineTo(...stroke.points[i]);
          context.stroke();
          context.restore();
          item.done = until;
        }
        if (time <= end && !place) {
          const [x, y] = stroke.points[until];
          place = { color: stroke.color, x, y, down: time >= start };
        }
      }
      const last = STROKES[STROKES.length - 1];
      const [x, y] = last.points[last.points.length - 1];
      return place ?? { color: last.color, x, y, down: false };
    },
  };
}
