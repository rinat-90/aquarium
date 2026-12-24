const SHADOW = 'rgba(2, 20, 32, 0.6)';

const font = (size: number, weight: number) =>
  `${weight} ${size}px 'Onest Variable', system-ui, sans-serif`;

type Text = { text: string; x: number; y: number; size: number; weight: number; maxWidth?: number };

/** White words that stay readable over bright water. */
export function drawText(
  context: CanvasRenderingContext2D,
  { text, x, y, size, weight, maxWidth }: Text,
) {
  context.save();
  context.fillStyle = '#fff';
  context.shadowColor = SHADOW;
  context.shadowBlur = size * 0.6;
  let fitted = size;
  context.font = font(fitted, weight);
  while (maxWidth && fitted > size / 2 && context.measureText(text).width > maxWidth) {
    fitted -= 2;
    context.font = font(fitted, weight);
  }
  context.fillText(text, x, y, maxWidth);
  context.restore();
}

/** Tells whoever sees the picture or the video where the fish comes from. */
export function drawBrandMark(context: CanvasRenderingContext2D) {
  const { width, height } = context.canvas;
  context.textAlign = 'right';
  drawText(context, {
    text: 'drawarium.app',
    x: width - 32,
    y: height - 32,
    size: 32,
    weight: 600,
  });
}
