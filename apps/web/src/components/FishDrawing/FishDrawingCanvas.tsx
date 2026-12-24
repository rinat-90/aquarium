import { lazy, Suspense, useEffect, useRef, useState, type PointerEvent } from 'react';

import { cropDrawing } from '@aquarium/drawing';
import {
  FISH_TEMPLATES,
  getFishTemplateAssets,
  type FishTemplateId,
} from '../../lib/image-processing/fishTemplateRegistry';
import { FISH_NAME_MAX_LENGTH } from '../../lib/fish-name';
import {
  forgetDrawingDraft,
  readDrawingDraft,
  saveDrawingDraft,
  type DrawingDraft,
} from '../../lib/drawing-draft';
import { Loading, Skeleton } from '../ui/Skeleton';
import './FishDrawingCanvas.css';

import { FISH_SPECIES, FISH_SPECIES_LIST, type FishSpeciesId } from '../../config/fishSpecies';
import { ArtistField } from '../ArtistField/ArtistField';
import { Button } from '../ui/Button';
import { ConfirmModal } from '../ui/ConfirmModal';
import { ModelSprite } from '../AquariumWindow/FishSprite';
import { loadFish3DPreview } from '../Fish3D/load-fish-3d-preview';

const Fish3DPreview = lazy(loadFish3DPreview);

export type FishCreation =
  | {
      type: 'drawn';
      name?: string;
      artist?: string;
      image: string;
      size: number;
      headDirection?: 'left' | 'right';
    }
  | {
      type: '3d';
      name?: string;
      artist?: string;
      model: FishSpeciesId;
      bodyColor: string;
      finColor: string;
      paintImage?: string;
      size: number;
    };

type FishDrawingCanvasProps = {
  mode?: 'draw' | 'color-3d';
  onDone: (fish: FishCreation) => void;
  remainingCapacity: number;
  /** Shows optional fields for the fish's name and its artist. Off in the native app, which names fish itself. */
  askName?: boolean;
  /**
   * Brings an unfinished drawing back after leaving the page. Whoever saves the
   * fish calls forgetDrawingDraft.
   */
  keepDraft?: boolean;
  /** The person started to paint or color a 3D fish, which is not kept as a draft. */
  onStarted3D?: () => void;
};

// Explicit template orientation avoids mistaking large decorative tails for heads.
// Users can override this using the existing Left/Right selector.
const TEMPLATE_HEAD_DIRECTION: Record<FishTemplateId, 'left' | 'right'> = {
  clownfish: 'left',
  angelfish: 'left',
  goldfish: 'left',
  'blue-tang': 'left',
  betta: 'left',
  guppy: 'left',
};

type Tool = 'brush' | 'eraser' | 'bucket';

const COLORS = [
  '#ff6b35',
  '#ffcc00',
  '#ef4444',
  '#ec4899',
  '#8b5cf6',
  '#3b82f6',
  '#06b6d4',
  '#22c55e',
  '#111827',
];

const BRUSH_SIZES = [
  {
    label: 'Small',
    size: 7,
  },
  {
    label: 'Medium',
    size: 14,
  },
  {
    label: 'Large',
    size: 26,
  },
];

const isBlank = (canvas: HTMLCanvasElement) => cropDrawing(canvas) === null;

export function FishDrawingCanvas({
  mode = 'draw',
  onDone,
  remainingCapacity,
  askName = false,
  keepDraft = false,
  onStarted3D,
}: FishDrawingCanvasProps) {
  // A drawing to put back on the page. It waits here until its page has loaded.
  const [draft] = useState(() => (keepDraft && mode === 'draw' ? readDrawingDraft() : null));
  const draftToRestoreRef = useRef<DrawingDraft | null>(draft);
  // Counts finished changes, so that each one is kept.
  const [changes, setChanges] = useState(0);
  // Phones show the tools first and the rest after. Wider screens show both.
  const [step, setStep] = useState<'make' | 'details'>('make');
  const [pageToOpen, setPageToOpen] = useState<{ id: FishTemplateId | null } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  const historyRef = useRef<ImageData[]>([]);
  const maskRef = useRef<HTMLCanvasElement | null>(null);
  const outlineRef = useRef<HTMLCanvasElement | null>(null);
  const [templateId, setTemplateId] = useState<FishTemplateId | null>(draft?.templateId ?? null);
  const [templateLoading, setTemplateLoading] = useState(false);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [fillNotice, setFillNotice] = useState<string | null>(null);
  const [blankDrawing, setBlankDrawing] = useState(false);

  const [isDrawing, setIsDrawing] = useState(false);

  const [color, setColor] = useState('#ff6b35');

  const [brushSize, setBrushSize] = useState(14);

  const [tool, setTool] = useState<Tool>('brush');

  const [canUndo, setCanUndo] = useState(false);

  // Null until the person picks a color, so each fish starts in its own.
  const [chosenBodyColor, setBodyColor] = useState<string | null>(null);

  const [chosenFinColor, setFinColor] = useState<string | null>(null);

  const [paintImage, setPaintImage] = useState<string | null>(null);

  const [fishSpecies, setFishSpecies] = useState<FishSpeciesId>('classic');

  const bodyColor = chosenBodyColor ?? FISH_SPECIES[fishSpecies].bodyColor;
  const finColor = chosenFinColor ?? FISH_SPECIES[fishSpecies].finColor;

  const [fishName, setFishName] = useState(draft?.name ?? '');
  const [artist, setArtist] = useState(draft?.artist ?? '');

  const [fishSize, setFishSize] = useState(draft?.size ?? 1);

  const [headDirection, setHeadDirection] = useState<'left' | 'right'>(
    draft?.headDirection ?? 'right',
  );

  const fishSizeLabel =
    fishSize < 0.75
      ? 'Tiny'
      : fishSize < 0.95
        ? 'Small'
        : fishSize < 1.1
          ? 'Medium'
          : fishSize < 1.3
            ? 'Large'
            : 'Huge';

  const fishCapacityCost = fishSize * fishSize;

  const hasCapacity = fishCapacityCost <= remainingCapacity + 0.0001;

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    const context = canvas.getContext('2d');

    if (!context) {
      return;
    }

    context.lineCap = 'round';
    context.lineJoin = 'round';
  }, []);

  // Each template is fitted into the same 600 × 400 editor coordinates.
  // Its grayscale mask is converted to alpha; its black printed lines become
  // a separate transparent overlay, so paint never obscures the details.
  useEffect(() => {
    if (mode !== 'draw') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    historyRef.current = [];
    setCanUndo(false);
    maskRef.current = null;
    outlineRef.current = null;
    setTemplateError(null);
    setFillNotice(null);

    let cancelled = false;
    const restoreDraft = () => {
      const waiting = draftToRestoreRef.current;
      if (!waiting) return;
      const paint = new Image();
      paint.onload = () => {
        if (cancelled) return;
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(paint, 0, 0);
        draftToRestoreRef.current = null;
      };
      paint.onerror = () => {
        draftToRestoreRef.current = null;
      };
      paint.src = waiting.paint;
    };

    if (!templateId) {
      setTemplateLoading(false);
      setTool((current) => (current === 'bucket' ? 'brush' : current));
      restoreDraft();
      return () => {
        cancelled = true;
      };
    }

    setTemplateLoading(true);
    const { mask, reference } = getFishTemplateAssets(templateId);
    const load = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Unable to load fish template assets.'));
        img.src = src;
      });
    void Promise.all([load(mask), load(reference)])
      .then(([shape, lines]) => {
        if (cancelled) return;
        const bounds = Math.min(
          (canvas.width * 0.85) / shape.width,
          (canvas.height * 0.88) / shape.height,
        );
        const w = shape.width * bounds;
        const h = shape.height * bounds;
        const x = (canvas.width - w) / 2;
        const y = (canvas.height - h) / 2;
        const makeCanvas = () => {
          const off = document.createElement('canvas');
          off.width = canvas.width;
          off.height = canvas.height;
          return off;
        };
        const maskCanvas = makeCanvas();
        const maskCtx = maskCanvas.getContext('2d', { willReadFrequently: true })!;
        maskCtx.drawImage(shape, x, y, w, h);
        const maskPixels = maskCtx.getImageData(0, 0, canvas.width, canvas.height);
        for (let i = 0; i < maskPixels.data.length; i += 4) {
          const luminance = maskPixels.data[i];
          maskPixels.data[i] = 255;
          maskPixels.data[i + 1] = 255;
          maskPixels.data[i + 2] = 255;
          maskPixels.data[i + 3] = luminance;
        }
        maskCtx.putImageData(maskPixels, 0, 0);

        const outlineCanvas = makeCanvas();
        const outlineCtx = outlineCanvas.getContext('2d', { willReadFrequently: true })!;
        outlineCtx.drawImage(lines, x, y, w, h);
        const outlinePixels = outlineCtx.getImageData(0, 0, canvas.width, canvas.height);
        for (let i = 0; i < outlinePixels.data.length; i += 4) {
          const lightness =
            (outlinePixels.data[i] + outlinePixels.data[i + 1] + outlinePixels.data[i + 2]) / 3;
          outlinePixels.data[i] = 25;
          outlinePixels.data[i + 1] = 40;
          outlinePixels.data[i + 2] = 52;
          outlinePixels.data[i + 3] = Math.round(Math.max(0, (220 - lightness) / 170) * 255);
        }
        outlineCtx.putImageData(outlinePixels, 0, 0);
        outlineCtx.globalCompositeOperation = 'destination-in';
        outlineCtx.drawImage(maskCanvas, 0, 0);
        outlineCtx.globalCompositeOperation = 'source-over';
        maskRef.current = maskCanvas;
        outlineRef.current = outlineCanvas;
        setTemplateLoading(false);
        restoreDraft();
        // Paint layer is kept independent; the reference is displayed as a CSS
        // overlay and only merged when exporting.
        const preview = outlineCanvas.toDataURL('image/png');
        setOutlinePreview(preview);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setTemplateError(error instanceof Error ? error.message : 'Template failed to load.');
          setTemplateLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [mode, templateId]);

  const [outlinePreview, setOutlinePreview] = useState<string | null>(null);

  // Keep the drawing as it is after every change, with what was typed about it.
  useEffect(() => {
    const canvas = canvasRef.current;
    // Until the kept drawing is back on the page, the page looks empty.
    if (!keepDraft || mode !== 'draw' || !canvas || draftToRestoreRef.current) return;
    if (isBlank(canvas)) forgetDrawingDraft();
    else {
      saveDrawingDraft({
        paint: canvas.toDataURL('image/png'),
        templateId,
        headDirection,
        size: fishSize,
        name: fishName,
        artist,
      });
    }
  }, [keepDraft, mode, changes, templateId, headDirection, fishSize, fishName, artist]);

  const openPage = (id: FishTemplateId | null) => {
    draftToRestoreRef.current = null;
    setTemplateId(id);
    // The free-draw guide looks right.
    setHeadDirection(id ? TEMPLATE_HEAD_DIRECTION[id] : 'right');
    setBlankDrawing(false);
    setOutlinePreview(null);
  };

  /** Another page starts a new drawing, so ask when there is one already. */
  const requestPage = (id: FishTemplateId | null) => {
    if (id === templateId) return;
    if (canvasRef.current && !isBlank(canvasRef.current)) setPageToOpen({ id });
    else openPage(id);
  };

  const constrainPaint = () => {
    const canvas = canvasRef.current;
    const mask = maskRef.current;
    if (!canvas || !mask || !templateId) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(mask, 0, 0);
    ctx.restore();
  };

  const getPosition = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;

    const rect = canvas.getBoundingClientRect();

    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),

      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  /**
   * Save the canvas before a stroke.
   * Undo restores this snapshot.
   */
  const saveHistory = () => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    const context = canvas.getContext('2d');

    if (!context) {
      return;
    }

    const snapshot = context.getImageData(0, 0, canvas.width, canvas.height);

    historyRef.current.push(snapshot);

    /**
     * Prevent unlimited memory growth.
     */
    if (historyRef.current.length > 30) {
      historyRef.current.shift();
    }

    setCanUndo(true);
  };

  // Flood-fill the region enclosed by the printed template lines. The line
  // overlay is not part of the paint layer, so it must act as a barrier here.
  const fillRegion = (x: number, y: number): boolean => {
    const canvas = canvasRef.current;
    const mask = maskRef.current;
    const outline = outlineRef.current;
    if (!canvas || !mask || !outline || !templateId) return false;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const maskCtx = mask.getContext('2d', { willReadFrequently: true });
    const lineCtx = outline.getContext('2d', { willReadFrequently: true });
    if (!ctx || !maskCtx || !lineCtx) return false;
    const w = canvas.width,
      h = canvas.height;
    const sx = Math.floor(x),
      sy = Math.floor(y);
    if (sx < 0 || sx >= w || sy < 0 || sy >= h) return false;
    const paint = ctx.getImageData(0, 0, w, h);
    const maskData = maskCtx.getImageData(0, 0, w, h).data;
    const lines = lineCtx.getImageData(0, 0, w, h).data;
    const total = w * h;
    const blocked = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      // Allow antialiased edges but stop at dark printed lines.
      blocked[i] = maskData[i * 4 + 3] < 128 || lines[i * 4 + 3] > 95 ? 1 : 0;
    }
    // Printed templates use DASHED lines, with gaps much wider than one pixel.
    // Morphological closing joins nearby dashes without making every stroke
    // permanently thick. Work on the outline alone (not the exterior mask).
    const lineBarrier = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      lineBarrier[i] = lines[i * 4 + 3] > 65 ? 1 : 0;
    }
    const radius = 7; // 15px closing kernel at the 600x400 editor resolution
    const dilated = new Uint8Array(total);
    // Separable square dilation: horizontal then vertical.
    const horizontal = new Uint8Array(total);
    for (let yy = 0; yy < h; yy++) {
      const base = yy * w;
      for (let xx = 0; xx < w; xx++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = xx + dx;
          if (nx >= 0 && nx < w && lineBarrier[base + nx]) {
            horizontal[base + xx] = 1;
            break;
          }
        }
      }
    }
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        for (let dy = -radius; dy <= radius; dy++) {
          const ny = yy + dy;
          if (ny >= 0 && ny < h && horizontal[ny * w + xx]) {
            dilated[yy * w + xx] = 1;
            break;
          }
        }
      }
    }
    // Erode back to a narrow line after connecting dashes. Ignore pixels
    // outside the image to avoid introducing a false frame.
    const erodedHorizontal = new Uint8Array(total);
    for (let yy = 0; yy < h; yy++) {
      const base = yy * w;
      for (let xx = 0; xx < w; xx++) {
        let solid = true;
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = xx + dx;
          if (nx >= 0 && nx < w && !dilated[base + nx]) {
            solid = false;
            break;
          }
        }
        erodedHorizontal[base + xx] = solid ? 1 : 0;
      }
    }
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        let solid = true;
        for (let dy = -radius; dy <= radius; dy++) {
          const ny = yy + dy;
          if (ny >= 0 && ny < h && !erodedHorizontal[ny * w + xx]) {
            solid = false;
            break;
          }
        }
        if (solid) blocked[yy * w + xx] = 1;
      }
    }
    const expanded = blocked;
    // Taps often land directly on an antialiased outline. Find a nearby
    // paintable pixel instead of silently ignoring the tap.
    let start = sy * w + sx;
    if (expanded[start]) {
      let found = -1;
      for (let r = 1; r <= 12 && found < 0; r++) {
        for (let dy = -r; dy <= r && found < 0; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            const nx = sx + dx,
              ny = sy + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const candidate = ny * w + nx;
            if (!expanded[candidate]) {
              found = candidate;
              break;
            }
          }
        }
      }
      if (found < 0) {
        setFillNotice('Tap inside the fish, away from the lines.');
        return false;
      }
      start = found;
    }
    const rgb = [1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16));
    const source = start * 4;
    const target = paint.data.slice(source, source + 4);
    const same = (i: number) => {
      const j = i * 4;
      return (
        Math.abs(paint.data[j] - target[0]) <= 12 &&
        Math.abs(paint.data[j + 1] - target[1]) <= 12 &&
        Math.abs(paint.data[j + 2] - target[2]) <= 12 &&
        Math.abs(paint.data[j + 3] - target[3]) <= 12
      );
    };
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0,
      tail = 1;
    queue[0] = start;
    visited[start] = 1;
    const region: number[] = [];
    while (head < tail) {
      const i = queue[head++];
      if (expanded[i] || !same(i)) continue;
      region.push(i);
      const px = i % w;
      const neighbors = [
        px > 0 ? i - 1 : -1,
        px < w - 1 ? i + 1 : -1,
        i >= w ? i - w : -1,
        i < total - w ? i + w : -1,
      ];
      for (const next of neighbors) {
        if (next >= 0 && !visited[next] && !expanded[next]) {
          visited[next] = 1;
          queue[tail++] = next;
        }
      }
    }
    if (!region.length) return false;
    // Never paint almost the entire silhouette when an open/dashed boundary
    // leaks. Better to do nothing than destroy the child's existing colors.
    let fishPixels = 0;
    for (let i = 0; i < total; i++) {
      if (maskData[i * 4 + 3] >= 128) fishPixels++;
    }
    if (region.length > fishPixels * 0.48) {
      setFillNotice('This part is too open to fill. Color it with the brush.');
      return false;
    }
    setFillNotice(null);
    // No history entry for no-op fills.
    if (target[3] === 255 && rgb.every((v, i) => Math.abs(v - target[i]) <= 12)) return false;
    saveHistory();
    for (const i of region) {
      const j = i * 4;
      paint.data[j] = rgb[0];
      paint.data[j + 1] = rgb[1];
      paint.data[j + 2] = rgb[2];
      paint.data[j + 3] = 255;
    }
    ctx.putImageData(paint, 0, 0);
    constrainPaint();
    setChanges((count) => count + 1);
    return true;
  };

  const startDrawing = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    const context = canvas.getContext('2d');

    if (!context) {
      return;
    }

    setBlankDrawing(false);
    setFillNotice(null);

    const position = getPosition(event);
    if (tool === 'bucket') {
      fillRegion(position.x, position.y);
      return;
    }

    saveHistory();
    canvas.setPointerCapture(event.pointerId);

    context.beginPath();

    context.moveTo(position.x, position.y);

    /**
     * Draw a small dot immediately.
     *
     * This means a simple tap creates
     * something instead of requiring
     * pointer movement.
     */
    context.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';

    context.strokeStyle = color;

    context.fillStyle = color;

    context.lineWidth = brushSize;

    context.beginPath();

    context.arc(position.x, position.y, brushSize / 2, 0, Math.PI * 2);

    context.fill();
    constrainPaint();

    context.beginPath();

    context.moveTo(position.x, position.y);

    setIsDrawing(true);
  };

  const draw = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) {
      return;
    }

    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    const context = canvas.getContext('2d');

    if (!context) {
      return;
    }

    const position = getPosition(event);

    context.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';

    context.strokeStyle = color;

    context.lineWidth = brushSize;

    context.lineTo(position.x, position.y);

    context.stroke();
    constrainPaint();
  };

  const stopDrawing = (event?: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;

    if (canvas && event && canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }

    constrainPaint();
    if (isDrawing) setChanges((count) => count + 1);
    setIsDrawing(false);
  };

  const selectColor = (nextColor: string) => {
    setColor(nextColor);

    /**
     * Choosing a color automatically
     * switches back to the brush.
     */
    // Selecting a new color must not unexpectedly deactivate Paint Bucket.
    setTool((current) => (current === 'bucket' ? 'bucket' : 'brush'));
  };

  const undo = () => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    const context = canvas.getContext('2d');

    if (!context) {
      return;
    }

    const previous = historyRef.current.pop();

    if (!previous) {
      return;
    }

    context.putImageData(previous, 0, 0);

    setCanUndo(historyRef.current.length > 0);
    setChanges((count) => count + 1);
  };

  const clear = () => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    const context = canvas.getContext('2d');

    if (!context) {
      return;
    }

    /**
     * Clear is undoable too.
     */
    saveHistory();

    context.clearRect(0, 0, canvas.width, canvas.height);
    setChanges((count) => count + 1);
  };

  const showDetails = () => {
    if (mode === 'draw' && canvasRef.current && isBlank(canvasRef.current)) {
      setBlankDrawing(true);
      return;
    }
    setStep('details');
    window.scrollTo(0, 0);
  };

  const finish = () => {
    if (!hasCapacity) {
      return;
    }

    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    /**
     * Reset compositing before export.
     */
    const context = canvas.getContext('2d');

    if (context) {
      context.globalCompositeOperation = 'source-over';
    }

    let exportCanvas = canvas;
    if (templateId) {
      const mask = maskRef.current;
      const outline = outlineRef.current;
      if (!mask || !outline || templateLoading) return;
      const combined = document.createElement('canvas');
      combined.width = canvas.width;
      combined.height = canvas.height;
      const combinedCtx = combined.getContext('2d');
      if (!combinedCtx) return;
      // White base for uncolored regions and eyes; transparent outside the fish.
      combinedCtx.drawImage(mask, 0, 0);
      combinedCtx.drawImage(canvas, 0, 0);
      combinedCtx.drawImage(outline, 0, 0);
      exportCanvas = combined;
    }
    const image = cropDrawing(exportCanvas, {
      padding: 16,
    });

    if (!image) {
      setBlankDrawing(true);
      return;
    }

    onDone({
      type: 'drawn',
      name: fishName,
      artist,
      image,
      size: fishSize,
      headDirection,
    });
  };

  const finish3D = () => {
    if (!hasCapacity) {
      return;
    }

    onDone({
      type: '3d',
      name: fishName,
      artist,
      model: fishSpecies,
      bodyColor,
      finColor,
      size: fishSize,
      ...(paintImage
        ? {
            paintImage,
          }
        : {}),
    });
  };

  const palette = (value: string, choose: (color: string) => void) => (
    <div className="fish-editor__palette">
      {COLORS.map((swatch) => (
        <button
          key={swatch}
          type="button"
          className={`fish-editor__swatch ${value === swatch ? 'is-selected' : ''}`}
          style={{ backgroundColor: swatch }}
          onClick={() => choose(swatch)}
          aria-label={`Choose ${swatch}`}
          aria-pressed={value === swatch}
        />
      ))}
      <input
        type="color"
        value={value}
        onChange={(event) => choose(event.target.value)}
        aria-label="Custom color"
        className="fish-editor__color-input"
      />
    </div>
  );

  return (
    <div className="fish-editor" data-mode={mode} data-step={step}>
      <div className="fish-editor__workspace">
        <section
          className="fish-editor__stage"
          aria-label={mode === 'draw' ? 'Fish drawing canvas' : '3D fish preview'}
        >
          {mode === 'draw' ? (
            <div className="fish-editor__canvas-wrap">
              {templateId && outlinePreview && !templateLoading && (
                <img
                  className="fish-editor__template-outline"
                  src={outlinePreview}
                  alt=""
                  aria-hidden="true"
                />
              )}
              {templateLoading && (
                <Loading label="Loading the coloring page…">
                  <Skeleton shape="paper" className="skeleton-canvas" />
                </Loading>
              )}
              {!templateId && (
                <div className="fish-editor__guide" aria-hidden="true">
                  <svg viewBox="0 0 600 320" width="100%" height="100%">
                    <path
                      d="M155 160 C110 130 72 96 38 72 C48 116 50 140 50 160 C50 180 48 204 38 248 C72 224 110 190 155 160 Z"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="5"
                    />
                    <path
                      d="M145 160 C190 78 300 60 405 86 C485 106 540 132 555 160 C540 188 485 214 405 234 C300 260 190 242 145 160 Z"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="5"
                      strokeDasharray="11 9"
                      strokeLinecap="round"
                    />
                    <path
                      d="M280 82 C305 42 345 35 375 76 M295 239 C320 276 355 278 380 230"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="5"
                      strokeDasharray="9 8"
                      strokeLinecap="round"
                    />
                    <circle cx="475" cy="137" r="10" fill="currentColor" />
                    <path
                      d="M510 170 Q525 180 538 168"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              )}
              <canvas
                ref={canvasRef}
                width={600}
                height={400}
                onPointerDown={startDrawing}
                onPointerMove={draw}
                onPointerUp={stopDrawing}
                onPointerCancel={stopDrawing}
                className="fish-editor__canvas"
                style={{
                  cursor: tool === 'bucket' ? 'pointer' : tool === 'eraser' ? 'cell' : 'crosshair',
                }}
              />
            </div>
          ) : (
            <div className="fish-editor__3d-stage">
              <Suspense fallback={<div style={{ height: 540 }} />}>
                <Fish3DPreview
                  key={fishSpecies}
                  species={fishSpecies}
                  bodyColor={bodyColor}
                  finColor={finColor}
                  size={fishSize}
                  height={540}
                  onPaintChange={(image) => {
                    setPaintImage(image);
                    if (image) onStarted3D?.();
                  }}
                />
              </Suspense>
            </div>
          )}
        </section>

        <aside className="fish-editor__sidebar" aria-label="Fish editing tools">
          <div className="fish-editor__make">
            {mode === 'color-3d' ? (
              <>
                <div className="fish-editor__section">
                  <h2>Fish</h2>
                  <div className="fish-editor__species" role="group" aria-label="Kind of fish">
                    {FISH_SPECIES_LIST.map(({ id, name, bodyColor: body, finColor: fins }) => (
                      <button
                        type="button"
                        key={id}
                        onClick={() => {
                          setFishSpecies(id);
                          setPaintImage(null);
                        }}
                        aria-pressed={fishSpecies === id}
                      >
                        <ModelSprite species={id} bodyColor={body} finColor={fins} />
                        {name}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="fish-editor__section">
                  <h2>{FISH_SPECIES[fishSpecies].bodyLabel ?? 'Body'}</h2>
                  {palette(bodyColor, (next) => {
                    setBodyColor(next);
                    onStarted3D?.();
                  })}
                </div>
                <div className="fish-editor__section">
                  <h2>{FISH_SPECIES[fishSpecies].finLabel ?? 'Fins and tail'}</h2>
                  {palette(finColor, (next) => {
                    setFinColor(next);
                    onStarted3D?.();
                  })}
                </div>
              </>
            ) : (
              <>
                <div className="fish-editor__section fish-editor__section--page">
                  <h2>Page</h2>
                  <div className="ui-segments">
                    <button
                      type="button"
                      aria-pressed={!templateId}
                      onClick={() => requestPage(null)}
                    >
                      Blank
                    </button>
                    <button
                      type="button"
                      aria-pressed={!!templateId}
                      onClick={() => {
                        if (!templateId) requestPage('goldfish');
                      }}
                    >
                      Coloring page
                    </button>
                  </div>
                  {templateId && (
                    <div
                      className="fish-editor__template-grid"
                      role="group"
                      aria-label="Choose fish template"
                    >
                      {FISH_TEMPLATES.map((fish) => (
                        <button
                          type="button"
                          key={fish.id}
                          aria-pressed={templateId === fish.id}
                          onClick={() => requestPage(fish.id)}
                        >
                          <img src={getFishTemplateAssets(fish.id).reference} alt="" />
                          <span>{fish.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {templateError && (
                    <p role="alert" className="fish-editor__hint">
                      {templateError}
                    </p>
                  )}
                  {templateId && (
                    <p className="fish-editor__hint">
                      Pick Fill and tap a part of the fish to color it.
                    </p>
                  )}
                </div>
                <div className="fish-editor__section fish-editor__section--colors">
                  <h2>Color</h2>
                  {palette(color, selectColor)}
                </div>
                <div className="fish-editor__section">
                  <h2>Brush</h2>
                  <div className="ui-segments">
                    {BRUSH_SIZES.map((brush) => (
                      <button
                        type="button"
                        key={brush.size}
                        aria-pressed={tool === 'brush' && brushSize === brush.size}
                        onClick={() => {
                          setBrushSize(brush.size);
                          setTool('brush');
                        }}
                      >
                        {brush.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="fish-editor__section fish-editor__section--tools">
                  <h2>Tools</h2>
                  <div className="fish-editor__tool-grid">
                    {templateId && (
                      <button
                        type="button"
                        aria-pressed={tool === 'bucket'}
                        onClick={() => setTool('bucket')}
                        disabled={templateLoading || !!templateError}
                        title="Tap an enclosed section to fill it"
                      >
                        Fill
                      </button>
                    )}
                    <button
                      type="button"
                      aria-pressed={tool === 'eraser'}
                      onClick={() => setTool('eraser')}
                    >
                      Eraser
                    </button>
                    <button type="button" onClick={undo} disabled={!canUndo}>
                      Undo
                    </button>
                    <button type="button" onClick={clear}>
                      Clear
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="fish-editor__details">
            {/* Templates already know which way they look. */}
            {mode === 'draw' && !templateId && (
              <div className="fish-editor__section">
                <h2>It looks to the</h2>
                <div className="ui-segments" role="group" aria-label="Fish head direction">
                  <button
                    type="button"
                    aria-pressed={headDirection === 'left'}
                    onClick={() => setHeadDirection('left')}
                  >
                    Left
                  </button>
                  <button
                    type="button"
                    aria-pressed={headDirection === 'right'}
                    onClick={() => setHeadDirection('right')}
                  >
                    Right
                  </button>
                </div>
              </div>
            )}

            <div className="fish-editor__section fish-editor__capacity">
              <div className="fish-editor__size-header">
                <h2>Size</h2>
                <span>{fishSizeLabel}</span>
              </div>
              <input
                type="range"
                min={0.6}
                max={1.4}
                step={0.05}
                value={fishSize}
                onChange={(event) => setFishSize(Number(event.target.value))}
                aria-label="Fish size"
              />
              {!hasCapacity && (
                <p className="fish-editor__capacity-full">
                  This aquarium is almost full. Make the fish smaller.
                </p>
              )}
            </div>
            {askName && (
              <div className="fish-editor__section">
                <label className="fish-editor__name-label" htmlFor="fish-editor-name">
                  Name <span>(optional)</span>
                </label>
                <input
                  id="fish-editor-name"
                  className="ui-input"
                  value={fishName}
                  maxLength={FISH_NAME_MAX_LENGTH}
                  autoComplete="off"
                  placeholder="Bubbles"
                  onChange={(event) => setFishName(event.target.value)}
                />
              </div>
            )}
            {askName && <ArtistField value={artist} onChange={setArtist} />}
          </div>
          <div className="fish-editor__actions">
            {fillNotice && (
              <p role="status" className="fish-editor__blank">
                {fillNotice}
              </p>
            )}
            {blankDrawing && (
              <p role="alert" className="fish-editor__blank">
                The page is empty. Draw a fish first.
              </p>
            )}
            <Button
              className="fish-editor__next"
              disabled={!!templateId && (templateLoading || !!templateError)}
              onClick={showDetails}
            >
              Next
            </Button>
            <Button
              variant="secondary"
              className="fish-editor__keep"
              onClick={() => setStep('make')}
            >
              {mode === 'draw' ? 'Keep drawing' : 'Keep painting'}
            </Button>
            <button
              type="button"
              className="ui-button ui-button--primary fish-editor__add"
              onClick={mode === 'draw' ? finish : finish3D}
              disabled={
                !hasCapacity ||
                (mode === 'draw' && !!templateId && (templateLoading || !!templateError))
              }
            >
              {!hasCapacity ? 'Aquarium full' : 'Add to aquarium'}
            </button>
          </div>
        </aside>
      </div>
      {pageToOpen && (
        <ConfirmModal
          title="Start a new drawing?"
          message="The new page is empty. What you drew will be gone."
          confirmLabel="Start a new drawing"
          onConfirm={async () => openPage(pageToOpen.id)}
          onClose={() => setPageToOpen(null)}
        />
      )}
    </div>
  );
}
