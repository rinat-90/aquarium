import * as THREE from 'three';
import type { Fish3DModel } from '../fish3DModel';
import { createBodyPaint } from './bodyPaint';
import { buildBody, buildEyes, buildFins, type BodyShape, type FinShape } from './fishGeometry';
import {
  createEyeMaterial,
  createFinMaterial,
  createSkinMaterial,
  type SwimUniforms,
} from './fishMaterials';
import { createGlance } from './glance';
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

export function createRealisticFish(kind: FishKind): Fish3DModel {
  const parts = getSharedParts(kind);
  const group = new THREE.Group();

  const paint = createBodyPaint(kind.body.paintLayout === 'sphere' ? 'around' : 'rings');

  const tailEnd = Math.min(...kind.fins.flatMap((fin) => fin.edge.map(([x]) => x)));
  const nose = kind.body.halfLength;
  const swim: SwimUniforms = {
    uSwim: { value: new THREE.Vector4(0, 0, 0, 0) },
    uSpine: { value: new THREE.Vector4(nose, nose - tailEnd, kind.stroke, kind.ripple) },
    uGaze: { value: new THREE.Vector2() },
  };
  const bodyColor = new THREE.Color('#ff8a3d');
  const finColor = new THREE.Color('#ffb347');

  const skinMaterial = createSkinMaterial(swim, {
    uSkin: { value: parts.skin },
    uAccent: { value: finColor },
    uPaint: paint.uPaint,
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

  const glance = createGlance(swim.uGaze.value);

  return {
    group,
    body,
    ...paint.model,
    swim: ({ phase, effort, curl, finPhase }) => {
      swim.uSwim.value.set(phase, effort, curl, finPhase);
      glance(finPhase);
    },
    setBodyColor: (color) => bodyColor.set(color),
    setFinColor: (color) => finColor.set(color),
    dispose: () => {
      paint.dispose();
      skinMaterial.dispose();
      finMaterial.dispose();
      eyeMaterial.dispose();
    },
  };
}
