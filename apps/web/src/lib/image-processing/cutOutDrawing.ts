import { findDrawing } from './findDrawing';
import { PhotoProblem } from './photoProblem';
import { msg } from '../../i18n';

const MAX_SIZE = 1200;

/** Cuts a child's own drawing out of a photo. The photo stays on this device. */
export async function cutOutDrawing(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas is unavailable.');
  try {
    const scale = Math.min(1, MAX_SIZE / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  } finally {
    bitmap.close();
  }

  const drawing = findDrawing(ctx.getImageData(0, 0, canvas.width, canvas.height));
  if (!drawing) {
    throw new PhotoProblem(
      msg(
        "We couldn't find a drawing in this photo. Show the whole sheet and make sure the outline is closed.",
      ),
    );
  }
  canvas.width = drawing.width;
  canvas.height = drawing.height;
  ctx.putImageData(new ImageData(drawing.data, drawing.width, drawing.height), 0, 0);
  return canvas.toDataURL('image/png');
}
