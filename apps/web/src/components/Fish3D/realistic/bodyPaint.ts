import * as THREE from 'three';
import type { Fish3DModel } from '../fish3DModel';
import { loadPaint } from '../loadPaint';

let blankPaint: THREE.DataTexture | null = null;

/** Stands in for the paint canvas of an animal nobody painted, which then costs no memory. */
function getBlankPaint() {
  if (!blankPaint) {
    blankPaint = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    blankPaint.needsUpdate = true;
  }
  return blankPaint;
}

type PaintedModel = Pick<
  Fish3DModel,
  'paintCanvas' | 'paintTexture' | 'mirrorPaint' | 'showPaint' | 'setPaintImage'
>;

/**
 * The canvas a person paints on. Saved paintings depend on how it lies on the body:
 * `around` goes around the animal from left to right and has its poles at the top
 * and bottom, `rings` runs from tail to nose and closes around the body.
 */
export function createBodyPaint(layout: 'around' | 'rings') {
  const paintCanvas = document.createElement('canvas');
  paintCanvas.width = 1024;
  paintCanvas.height = 512;
  const context = paintCanvas.getContext('2d');
  if (!context) throw new Error('Could not create fish paint canvas.');
  const paintTexture = new THREE.CanvasTexture(paintCanvas);
  paintTexture.colorSpace = THREE.SRGBColorSpace;
  // The canvas closes around the body, so the brush must not leave a seam.
  if (layout === 'around') paintTexture.wrapS = THREE.RepeatWrapping;
  else paintTexture.wrapT = THREE.RepeatWrapping;

  const uPaint = { value: getBlankPaint() as THREE.Texture };
  let disposed = false;
  let loadVersion = 0;

  const model: PaintedModel = {
    paintCanvas,
    paintTexture,
    mirrorPaint: layout === 'around' ? 'horizontal' : 'vertical',
    showPaint: () => {
      uPaint.value = paintTexture;
    },
    setPaintImage: async (image) => {
      const version = ++loadVersion;
      uPaint.value = getBlankPaint();
      context.clearRect(0, 0, paintCanvas.width, paintCanvas.height);
      if (!image) return;
      const source = await loadPaint(image);
      if (!source || disposed || version !== loadVersion) return;
      context.clearRect(0, 0, paintCanvas.width, paintCanvas.height);
      context.drawImage(source, 0, 0, paintCanvas.width, paintCanvas.height);
      paintTexture.needsUpdate = true;
      uPaint.value = paintTexture;
    },
  };

  return {
    model,
    uPaint,
    blank: getBlankPaint(),
    dispose: () => {
      disposed = true;
      paintTexture.dispose();
    },
  };
}
