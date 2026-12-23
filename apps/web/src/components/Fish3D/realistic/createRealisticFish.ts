import * as THREE from 'three';
import type { Fish3DModel } from '../fish3DModel';
import { buildBody, buildEyes, buildFins, type BodyShape, type FinShape } from './fishGeometry';
import {
  createEyeMaterial,
  createFinMaterial,
  createSkinMaterial,
  type SwimUniforms,
} from './fishMaterials';
import { drawFin, drawSkin, type SkinPattern } from './fishTextures';

export type FishKind = {
  body: BodyShape;
  fins: FinShape[];
  skin: SkinPattern;
  finRays: number;
  finSpots?: number;
  /** How see-through the edges of the fins are, from 0 to 1. */
  finClear: number;
  /** How much of the body color runs into the fins. */
  finRootMix: number;
  eye: { place: number; height: number; radius: number; iris: string };
  /** How far the body swings, and how far the fins wave. */
  stroke: number;
  ripple: number;
};

type SharedParts = {
  body: THREE.BufferGeometry;
  fins: THREE.BufferGeometry;
  eyes: THREE.BufferGeometry;
  skin: THREE.Texture;
  fin: THREE.Texture;
};

// Shape and pattern are the same for every fish of a kind, so they are made once
// and kept while the page is open. Only colors, paint and movement are per fish.
const sharedParts = new WeakMap<FishKind, SharedParts>();

function getSharedParts(kind: FishKind): SharedParts {
  let parts = sharedParts.get(kind);
  if (!parts) {
    parts = {
      body: buildBody(kind.body),
      fins: buildFins(kind.fins),
      eyes: buildEyes(kind.body, kind.eye.place, kind.eye.height, kind.eye.radius),
      skin: drawSkin(kind.skin),
      fin: drawFin(kind.finRays, kind.finSpots ?? 0, kind.finClear),
    };
    sharedParts.set(kind, parts);
  }
  return parts;
}

let blankPaint: THREE.DataTexture | null = null;

/** Stands in for the paint canvas of a fish nobody painted, which then costs no memory. */
function getBlankPaint() {
  if (!blankPaint) {
    blankPaint = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    blankPaint.needsUpdate = true;
  }
  return blankPaint;
}

export function createRealisticFish(kind: FishKind): Fish3DModel {
  const parts = getSharedParts(kind);
  const group = new THREE.Group();

  const paintCanvas = document.createElement('canvas');
  paintCanvas.width = 1024;
  paintCanvas.height = 512;
  const paintContext = paintCanvas.getContext('2d');
  if (!paintContext) throw new Error('Could not create fish paint canvas.');
  const paintTexture = new THREE.CanvasTexture(paintCanvas);
  paintTexture.colorSpace = THREE.SRGBColorSpace;
  // The canvas closes around the body, so the brush must not leave a seam.
  if (kind.body.paintLayout === 'sphere') paintTexture.wrapS = THREE.RepeatWrapping;
  else paintTexture.wrapT = THREE.RepeatWrapping;

  const tailEnd = Math.min(...kind.fins.flatMap((fin) => fin.edge.map(([x]) => x)));
  const nose = kind.body.halfLength;
  const swim: SwimUniforms = {
    uSwim: { value: new THREE.Vector4(0, 0, 0, 0) },
    uSpine: { value: new THREE.Vector4(nose, nose - tailEnd, kind.stroke, kind.ripple) },
    uGaze: { value: new THREE.Vector2() },
  };
  const bodyColor = new THREE.Color('#ff8a3d');
  const finColor = new THREE.Color('#ffb347');
  const uPaint = { value: getBlankPaint() as THREE.Texture };

  const skinMaterial = createSkinMaterial(swim, {
    uSkin: { value: parts.skin },
    uAccent: { value: finColor },
    uPaint,
  });
  skinMaterial.color = bodyColor;
  const finMaterial = createFinMaterial(swim, {
    uFin: { value: parts.fin },
    uBody: { value: bodyColor },
    uRootMix: { value: kind.finRootMix },
  });
  finMaterial.color = finColor;
  const eyeMaterial = createEyeMaterial(swim, new THREE.Color(kind.eye.iris));

  const body = new THREE.Mesh(parts.body, skinMaterial);
  body.name = 'fish-paintable-body';
  const fins = new THREE.Mesh(parts.fins, finMaterial);
  fins.name = 'fish-fins';
  const eyes = new THREE.Mesh(parts.eyes, eyeMaterial);
  eyes.name = 'fish-eyes';
  group.add(body, eyes, fins);

  // Slight angle in the creator preview.
  group.rotation.y = -0.18;

  const gazeStart = Math.random() * 100;
  let disposed = false;
  let paintLoadVersion = 0;

  return {
    group,
    body,
    paintCanvas,
    paintTexture,
    mirrorPaint: kind.body.paintLayout === 'sphere' ? 'horizontal' : 'vertical',
    showPaint: () => {
      uPaint.value = paintTexture;
    },
    swim: ({ phase, effort, curl, finPhase }) => {
      swim.uSwim.value.set(phase, effort, curl, finPhase);
      // The eyes hold still, then glance somewhere else.
      const glance = finPhase * 0.09 + gazeStart;
      const step = Math.floor(glance);
      const move = THREE.MathUtils.smoothstep(glance - step, 0, 0.06);
      const target = (index: number) => Math.sin(index * 78.23) * 0.16;
      const x = THREE.MathUtils.lerp(target(step), target(step + 1), move);
      const y = THREE.MathUtils.lerp(target(step + 0.5), target(step + 1.5), move);
      swim.uGaze.value.set(x, y * 0.6);
    },
    setBodyColor: (color) => bodyColor.set(color),
    setFinColor: (color) => finColor.set(color),
    setPaintImage: (image) => {
      const version = ++paintLoadVersion;
      uPaint.value = getBlankPaint();
      paintContext.clearRect(0, 0, paintCanvas.width, paintCanvas.height);
      if (!image) return;
      const source = new Image();
      source.onload = () => {
        if (disposed || version !== paintLoadVersion) return;
        paintContext.clearRect(0, 0, paintCanvas.width, paintCanvas.height);
        paintContext.drawImage(source, 0, 0, paintCanvas.width, paintCanvas.height);
        paintTexture.needsUpdate = true;
        uPaint.value = paintTexture;
      };
      source.onerror = () => {
        if (!disposed && version === paintLoadVersion) {
          console.error('Failed to load fish paint image.');
        }
      };
      source.src = image;
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      paintLoadVersion += 1;
      paintTexture.dispose();
      skinMaterial.dispose();
      finMaterial.dispose();
      eyeMaterial.dispose();
    },
  };
}
