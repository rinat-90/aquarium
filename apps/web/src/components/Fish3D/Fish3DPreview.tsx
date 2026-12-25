import { useEffect, useRef, useState } from 'react';

import * as THREE from 'three';

import { Icon } from '../ui/Icon';
import './Fish3DPreview.css';

import type { FishSpeciesId } from '../../config/fishSpecies';
import { createFishModel } from './createFishModel';
import type { Fish3DModel } from './fish3DModel';
import { framingOf } from './framing';
import { mirrorPaintPoint, type PaintPoint } from './mirrorPaintPoint';

type Fish3DPreviewProps = {
  bodyColor: string;
  finColor: string;
  height?: number;
  size?: number;
  paintImage?: string;
  editable?: boolean;
  species?: FishSpeciesId;
  onPaintChange?: (paintImage: string | null) => void;
};

/** How fast the tail beats here, in radians a second. */
const STROKE_SPEED = 5.5;
const CALM_STROKE_SPEED: Partial<Record<FishSpeciesId, number>> = {
  turtle: 2.1,
  jellyfish: 2.7,
  shark: 3.4,
  stingray: 3,
  octopus: 2.1,
  'sea-dragon': 1.8,
  lionfish: 2.6,
  pufferfish: 4.2,
};

/** Every now and then a pufferfish shows how round it can get. */
function puffAt(seconds: number) {
  const time = seconds % 14;
  return THREE.MathUtils.smoothstep(time, 4, 5.2) * (1 - THREE.MathUtils.smoothstep(time, 8, 11));
}

type InteractionMode = 'paint' | 'rotate';

const PAINT_COLORS = [
  '#ff2d8d',
  '#ff3b30',
  '#ff9500',
  '#ffcc00',
  '#34c759',
  '#00b8d9',
  '#007aff',
  '#5856d6',
  '#af52de',
  '#ffffff',
  '#111111',
];

const BRUSH_SIZES = [
  {
    label: 'S',
    value: 12,
  },
  {
    label: 'M',
    value: 22,
  },
  {
    label: 'L',
    value: 38,
  },
];

export function Fish3DPreview({
  bodyColor,
  finColor,
  height = 400,
  size = 1,
  paintImage,
  editable = true,
  species = 'classic',
  onPaintChange,
}: Fish3DPreviewProps) {
  // Development preview: add ?previewFinny=1 to a page that renders Fish3DPreview.
  const selectedSpecies: FishSpeciesId =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('previewFinny')
      ? 'finny'
      : species;

  const containerRef = useRef<HTMLDivElement>(null);

  const fitCameraRef = useRef<(() => void) | null>(null);

  const fishRef = useRef<Fish3DModel | null>(null);

  /*
   * Interaction mode
   */
  const modeRef = useRef<InteractionMode>('rotate');

  const [mode, setMode] = useState<InteractionMode>('rotate');

  /*
   * Brush settings
   */
  const brushColorRef = useRef('#ff2d8d');

  const brushSizeRef = useRef(22);

  const eraserRef = useRef(false);

  const bothSidesRef = useRef(true);

  const onPaintChangeRef = useRef(onPaintChange);

  useEffect(() => {
    onPaintChangeRef.current = onPaintChange;
  }, [onPaintChange]);

  const [brushColor, setBrushColor] = useState('#ff2d8d');

  const [brushSize, setBrushSize] = useState(22);

  const [eraser, setEraser] = useState(false);

  // A fish painted on one side only looks blank as soon as it turns around.
  const [bothSides, setBothSides] = useState(true);

  /*
   * Painting commands are created
   * inside the Three.js effect but
   * triggered by React buttons.
   */
  const undoRef = useRef<(() => void) | null>(null);

  const clearRef = useRef<(() => void) | null>(null);

  /*
   * Used only to update the enabled
   * state of the Undo button.
   */
  const [canUndo, setCanUndo] = useState(false);

  /*
   * Sync React state with refs.
   */
  useEffect(() => {
    modeRef.current = mode;
    if (fishRef.current?.showCloseUp) {
      fishRef.current.showCloseUp(mode === 'paint');
      fitCameraRef.current?.();
    }
  }, [mode]);

  useEffect(() => {
    brushColorRef.current = brushColor;
  }, [brushColor]);

  useEffect(() => {
    brushSizeRef.current = brushSize;
  }, [brushSize]);

  useEffect(() => {
    eraserRef.current = eraser;
  }, [eraser]);

  useEffect(() => {
    bothSidesRef.current = bothSides;
  }, [bothSides]);

  /*
   * Update fish colors without
   * recreating the Three.js scene.
   */
  useEffect(() => {
    fishRef.current?.setBodyColor(bodyColor);
  }, [bodyColor]);

  useEffect(() => {
    fishRef.current?.setFinColor(finColor);
  }, [finColor]);

  useEffect(() => {
    fishRef.current?.group.scale.setScalar(size);
  }, [size]);

  /*
   * Create Three.js scene once.
   */
  useEffect(() => {
    const container = containerRef.current;

    if (!container) {
      return;
    }

    const scene = new THREE.Scene();

    const camera = new THREE.OrthographicCamera(-4, 4, 4, -4, 0.1, 200);

    camera.position.set(0, 0.2, 8);

    const renderer = new THREE.WebGLRenderer({
      // The water behind the fish is the page's own background.
      alpha: true,
      antialias: true,
    });

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    renderer.outputColorSpace = THREE.SRGBColorSpace;

    renderer.toneMapping = THREE.ACESFilmicToneMapping;

    renderer.toneMappingExposure = 1.1;

    // Keep the CSS display size independent of the Retina drawing buffer.
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.maxWidth = '100%';
    renderer.domElement.style.maxHeight = '100%';

    container.appendChild(renderer.domElement);

    /*
     * Lighting
     */
    const ambientLight = new THREE.HemisphereLight(0xffffff, 0x5d8ca3, 2.2);

    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 3);

    keyLight.position.set(4, 6, 6);

    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x9ee7ff, 1.5);

    fillLight.position.set(-4, 1, 4);

    scene.add(fillLight);

    /*
     * Fish
     */
    const { fish, finny: finnyAnimation } = createFishModel(
      selectedSpecies,
      bodyColor,
      finColor,
      paintImage,
    );
    // Play one short welcome reaction when Finny is selected.
    finnyAnimation?.celebrate(0.8);

    fishRef.current = fish;

    fish.group.scale.setScalar(size);

    scene.add(fish.group);

    // Orthographic framing: reliably fits the full silhouette on
    // narrow screens, including the tall angelfish dorsal/anal fins.
    const fitCamera = () => {
      const width = container.clientWidth;
      const currentHeight = container.clientHeight;
      if (width <= 0 || currentHeight <= 0) return;

      fish.group.updateWorldMatrix(true, true);
      const bounds = new THREE.Box3().setFromObject(fish.group);
      if (bounds.isEmpty()) return;

      const sphere = bounds.getBoundingSphere(new THREE.Sphere());
      const aspect = width / currentHeight;

      // A sphere leaves room for the silhouette as the user rotates it.
      const padding = framingOf(selectedSpecies).preview;
      const radius = Math.max(sphere.radius, 0.01) * padding;
      const halfHeight = Math.max(radius, radius / aspect);
      const halfWidth = halfHeight * aspect;

      camera.left = -halfWidth;
      camera.right = halfWidth;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.position.set(
        sphere.center.x,
        sphere.center.y,
        sphere.center.z + Math.max(12, sphere.radius * 5),
      );
      camera.lookAt(sphere.center);
      camera.updateProjectionMatrix();
    };

    fitCameraRef.current = fitCamera;

    /*
     * Painting / raycasting
     */
    const raycaster = new THREE.Raycaster();

    const pointer = new THREE.Vector2();

    const paintContext = fish.paintCanvas.getContext('2d');

    if (!paintContext) {
      fish.dispose();
      renderer.dispose();
      renderer.domElement.remove();

      return;
    }

    const emitPaintChange = () => {
      const image = fish.paintCanvas.toDataURL('image/png');

      onPaintChangeRef.current?.(image);
    };

    /*
     * Undo history.
     *
     * Each entry is the complete
     * paint canvas BEFORE an action.
     *
     * That means one complete stroke
     * becomes one Undo operation.
     */
    const history: ImageData[] = [];

    const HISTORY_LIMIT = 30;

    const updateCanUndo = () => {
      setCanUndo(history.length > 0);
    };

    const saveSnapshot = () => {
      const snapshot = paintContext.getImageData(
        0,
        0,
        fish.paintCanvas.width,
        fish.paintCanvas.height,
      );

      history.push(snapshot);

      /*
       * Keep memory usage bounded.
       */
      if (history.length > HISTORY_LIMIT) {
        history.shift();
      }

      updateCanUndo();
    };

    const restoreSnapshot = (snapshot: ImageData) => {
      paintContext.save();

      /*
       * putImageData ignores normal
       * compositing, but resetting here
       * keeps our canvas state clean.
       */
      paintContext.globalCompositeOperation = 'source-over';

      paintContext.putImageData(snapshot, 0, 0);

      paintContext.restore();

      fish.paintTexture.needsUpdate = true;
    };

    /*
     * Expose Undo to React.
     */
    undoRef.current = () => {
      const snapshot = history.pop();

      if (!snapshot) {
        updateCanUndo();

        return;
      }

      restoreSnapshot(snapshot);

      emitPaintChange();

      updateCanUndo();
    };

    /*
     * Expose Clear to React.
     *
     * Clear itself is undoable.
     */
    clearRef.current = () => {
      saveSnapshot();

      paintContext.clearRect(0, 0, fish.paintCanvas.width, fish.paintCanvas.height);

      fish.paintTexture.needsUpdate = true;

      onPaintChangeRef.current?.(null);
    };

    const getBodyIntersection = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();

      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;

      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);

      const intersections = raycaster.intersectObject(fish.body, false);

      return intersections[0] ?? null;
    };

    const getPaintPoint = (intersection: THREE.Intersection): PaintPoint | null => {
      const uv = intersection.uv;

      if (!uv) {
        return null;
      }

      return {
        x: uv.x * fish.paintCanvas.width,

        y: (1 - uv.y) * fish.paintCanvas.height,

        u: uv.x,
      };
    };

    /*
     * Configure normal painting
     * or erasing.
     */
    const configureBrush = (type: 'fill' | 'stroke') => {
      if (eraserRef.current) {
        paintContext.globalCompositeOperation = 'destination-out';

        if (type === 'fill') {
          paintContext.fillStyle = '#000000';
        } else {
          paintContext.strokeStyle = '#000000';
        }

        return;
      }

      paintContext.globalCompositeOperation = 'source-over';

      if (type === 'fill') {
        paintContext.fillStyle = brushColorRef.current;
      } else {
        paintContext.strokeStyle = brushColorRef.current;
      }
    };

    /*
     * The same spot on this side, and on the other one when both are painted.
     */
    const paintedSides = (point: PaintPoint) =>
      bothSidesRef.current
        ? [point, mirrorPaintPoint(point, fish.mirrorPaint, fish.paintCanvas)]
        : [point];

    /*
     * Paint one round point.
     */
    const paintPoint = (point: PaintPoint) => {
      paintContext.save();

      configureBrush('fill');

      for (const { x, y } of paintedSides(point)) {
        paintContext.beginPath();

        paintContext.arc(x, y, brushSizeRef.current / 2, 0, Math.PI * 2);

        paintContext.fill();
      }

      paintContext.restore();

      fish.paintTexture.needsUpdate = true;

      emitPaintChange();
    };

    /*
     * Connect two UV points.
     */
    const paintLine = (from: PaintPoint, to: PaintPoint) => {
      /*
       * Protect against UV seam.
       */
      const uDifference = Math.abs(to.u - from.u);

      if (uDifference > 0.5) {
        paintPoint(to);

        return;
      }

      paintContext.save();

      configureBrush('stroke');

      paintContext.lineWidth = brushSizeRef.current;

      paintContext.lineCap = 'round';

      paintContext.lineJoin = 'round';

      const ends = paintedSides(to);

      paintedSides(from).forEach((start, side) => {
        paintContext.beginPath();

        paintContext.moveTo(start.x, start.y);

        paintContext.lineTo(ends[side].x, ends[side].y);

        paintContext.stroke();
      });

      paintContext.restore();

      fish.paintTexture.needsUpdate = true;

      emitPaintChange();
    };

    /*
     * Pointer state
     */
    let painting = false;
    let rotating = false;

    let previousPaintPoint: PaintPoint | null = null;

    let previousX = 0;
    let previousY = 0;

    const handlePointerDown = (event: PointerEvent) => {
      if (!editable) {
        return;
      }

      /*
       * PAINT MODE
       */
      if (modeRef.current === 'paint') {
        const intersection = getBodyIntersection(event);

        if (!intersection) {
          return;
        }

        const point = getPaintPoint(intersection);

        if (!point) {
          return;
        }

        /*
         * Snapshot once at the start
         * of the stroke.
         */
        saveSnapshot();

        painting = true;

        fish.showPaint();

        previousPaintPoint = point;

        paintPoint(point);

        renderer.domElement.setPointerCapture(event.pointerId);

        return;
      }

      /*
       * ROTATE MODE
       */
      if (selectedSpecies === 'finny') {
        finnyAnimation?.celebrate();
      }

      rotating = true;

      previousX = event.clientX;

      previousY = event.clientY;

      renderer.domElement.setPointerCapture(event.pointerId);
    };

    const handlePointerMove = (event: PointerEvent) => {
      /*
       * PAINT MODE
       */
      if (painting) {
        const intersection = getBodyIntersection(event);

        if (!intersection) {
          previousPaintPoint = null;

          return;
        }

        const point = getPaintPoint(intersection);

        if (!point) {
          return;
        }

        if (previousPaintPoint) {
          paintLine(previousPaintPoint, point);
        } else {
          paintPoint(point);
        }

        previousPaintPoint = point;

        return;
      }

      /*
       * ROTATE MODE
       */
      if (!rotating) {
        return;
      }

      const deltaX = event.clientX - previousX;

      const deltaY = event.clientY - previousY;

      fish.group.rotation.y += deltaX * 0.01;

      fish.group.rotation.x += deltaY * 0.006;

      fish.group.rotation.x = THREE.MathUtils.clamp(fish.group.rotation.x, -0.45, 0.45);

      previousX = event.clientX;

      previousY = event.clientY;
    };

    const handlePointerUp = (event: PointerEvent) => {
      const finishedPainting = painting;

      painting = false;
      rotating = false;

      if (finishedPainting) {
        emitPaintChange();
      }

      previousPaintPoint = null;

      if (renderer.domElement.hasPointerCapture(event.pointerId)) {
        renderer.domElement.releasePointerCapture(event.pointerId);
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    renderer.domElement.addEventListener('pointermove', handlePointerMove);

    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    renderer.domElement.addEventListener('pointercancel', handlePointerUp);

    /*
     * Responsive renderer
     */
    const resize = () => {
      const width = container.clientWidth;

      const currentHeight = container.clientHeight;

      if (width === 0 || currentHeight === 0) {
        return;
      }

      renderer.setSize(width, currentHeight, false);

      fitCamera();
    };

    const resizeObserver = new ResizeObserver(resize);

    resizeObserver.observe(container);

    resize();

    /*
     * Animation
     */
    let animationFrame = 0;
    let lastSeconds: number | null = null;
    let phase = 0;
    let effort = 0.8;
    const strokeSpeed = CALM_STROKE_SPEED[selectedSpecies] ?? STROKE_SPEED;

    const animate = (time: number) => {
      const seconds = time * 0.001;
      const delta = lastSeconds === null ? 0 : Math.min(seconds - lastSeconds, 0.1);
      lastSeconds = seconds;

      if (finnyAnimation) {
        finnyAnimation.update(seconds);
      } else {
        // The fish holds still for the brush, which paints exactly where it touches.
        effort += ((modeRef.current === 'paint' ? 0 : 0.8) - effort) * (1 - Math.exp(-5 * delta));
        phase += delta * strokeSpeed;
        const puff = modeRef.current === 'paint' ? 0 : puffAt(seconds);
        fish.swim({ phase, effort, curl: 0, finPhase: seconds * 3.2, puff });
      }

      renderer.render(scene, camera);

      animationFrame = requestAnimationFrame(animate);
    };

    animationFrame = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animationFrame);

      resizeObserver.disconnect();
      fitCameraRef.current = null;

      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);

      renderer.domElement.removeEventListener('pointermove', handlePointerMove);

      renderer.domElement.removeEventListener('pointerup', handlePointerUp);

      renderer.domElement.removeEventListener('pointercancel', handlePointerUp);

      undoRef.current = null;
      clearRef.current = null;

      fishRef.current = null;

      fish.dispose();

      renderer.dispose();

      renderer.domElement.remove();
    };
  }, [selectedSpecies]);

  return (
    <div className="fish-3d-preview">
      {editable && (
        <div className="fish-3d-preview__modes" role="group" aria-label="Fish interaction mode">
          <button
            type="button"
            className={`fish-3d-preview__mode ${mode === 'paint' ? 'is-active' : ''}`}
            aria-pressed={mode === 'paint'}
            onClick={() => setMode('paint')}
          >
            <Icon name="brush" size={18} />
            Paint
          </button>
          <button
            type="button"
            className={`fish-3d-preview__mode ${mode === 'rotate' ? 'is-active' : ''}`}
            aria-pressed={mode === 'rotate'}
            onClick={() => setMode('rotate')}
          >
            <Icon name="turnRight" size={18} />
            Turn
          </button>
        </div>
      )}

      <div
        ref={containerRef}
        className="fish-3d-preview__canvas"
        style={{
          height,
          cursor: !editable ? 'default' : mode === 'paint' ? 'crosshair' : 'grab',
        }}
      />

      {editable && mode === 'paint' && (
        <div className="fish-3d-preview__tools" aria-label="Fish painting tools">
          <div className="fish-3d-preview__colors">
            {PAINT_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Use ${color}`}
                aria-pressed={!eraser && brushColor === color}
                className={`fish-3d-preview__swatch ${!eraser && brushColor === color ? 'is-active' : ''}`}
                style={{ backgroundColor: color }}
                onClick={() => {
                  setBrushColor(color);
                  setEraser(false);
                }}
              />
            ))}
            <input
              type="color"
              className="fish-3d-preview__color-input"
              value={brushColor}
              title="Custom color"
              aria-label="Custom paint color"
              onChange={(event) => {
                setBrushColor(event.target.value);
                setEraser(false);
              }}
            />
          </div>
          <div className="fish-3d-preview__actions">
            {BRUSH_SIZES.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`fish-3d-preview__tool ${brushSize === option.value ? 'is-active' : ''}`}
                aria-pressed={brushSize === option.value}
                onClick={() => setBrushSize(option.value)}
              >
                {option.label}
              </button>
            ))}
            <button
              type="button"
              className={`fish-3d-preview__tool ${eraser ? 'is-active' : ''}`}
              aria-pressed={eraser}
              onClick={() => setEraser((current) => !current)}
            >
              Eraser
            </button>
            <button
              type="button"
              className={`fish-3d-preview__tool ${bothSides ? 'is-active' : ''}`}
              aria-pressed={bothSides}
              onClick={() => setBothSides((current) => !current)}
            >
              Both sides
            </button>
            <button
              type="button"
              className="fish-3d-preview__tool"
              disabled={!canUndo}
              onClick={() => undoRef.current?.()}
            >
              Undo
            </button>
            <button
              type="button"
              className="fish-3d-preview__tool fish-3d-preview__tool--danger"
              onClick={() => clearRef.current?.()}
            >
              Clear
            </button>
          </div>
        </div>
      )}
      {editable && mode === 'rotate' && <p className="fish-3d-preview__hint">Drag to turn it</p>}
    </div>
  );
}
