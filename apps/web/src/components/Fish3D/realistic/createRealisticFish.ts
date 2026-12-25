import * as THREE from 'three';
import type { Fish3DModel, SwimPose } from '../fish3DModel';
import { createBodyPaint } from './bodyPaint';
import { buildBody, buildEyes, buildFins, type BodyShape, type FinShape } from './fishGeometry';
import {
  createEyeMaterial,
  createFinMaterial,
  createSkinMaterial,
  type Motion,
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
  /** How far the skin between the rays ends before their tips, and dark bands across them. */
  finNotch?: number;
  finBands?: number;
  /** How see-through the edges of the fins are, from 0 to 1. */
  finClear: number;
  /** How much of the body color runs into the fins. */
  finRootMix: number;
  eye: { place: number; height: number; radius: number; iris: string };
  /** How far the body swings, and how far the fins wave. */
  stroke: number;
  ripple: number;
  /** For one that does more than bend, and what its movement needs on every shape. */
  motion?: Motion;
  dress?: (shapes: Shapes) => Shapes;
};

type Shapes = Record<'body' | 'fins' | 'eyes', THREE.BufferGeometry>;

type SharedParts = Shapes & {
  skin: THREE.Texture;
  fin: THREE.Texture;
};

// Shape and pattern are the same for every fish of a kind, so they are made once
// and kept while the page is open. Only colors, paint and movement are per fish.
const sharedParts = new WeakMap<FishKind, SharedParts>();

function getSharedParts(kind: FishKind): SharedParts {
  let parts = sharedParts.get(kind);
  if (!parts) {
    const shapes = {
      body: buildBody(kind.body),
      fins: buildFins(kind.fins, kind.body.detail),
      eyes: buildEyes(kind.body, kind.eye.place, kind.eye.height, kind.eye.radius),
    };
    parts = {
      ...(kind.dress?.(shapes) ?? shapes),
      skin: drawSkin(kind.skin),
      fin: drawFin(kind.finRays, kind.finSpots ?? 0, kind.finClear, kind.finNotch, kind.finBands),
    };
    sharedParts.set(kind, parts);
  }
  return parts;
}

/** The shapes of a kind, and what one fish has of its own: colors, paint and movement. */
export function createFishParts(kind: FishKind) {
  const parts = getSharedParts(kind);

  const paint = createBodyPaint(kind.body.paintLayout === 'sphere' ? 'around' : 'rings');

  const tailEnd = Math.min(...kind.fins.flatMap((fin) => fin.edge.map(([x]) => x)));
  const nose = kind.body.halfLength;
  const swim: SwimUniforms = {
    uSwim: { value: new THREE.Vector4(0, 0, 0, 0) },
    uSpine: { value: new THREE.Vector4(nose, nose - tailEnd, kind.stroke, kind.ripple) },
    uGaze: { value: new THREE.Vector2() },
    uPuff: { value: 0 },
  };
  const bodyColor = new THREE.Color('#ff8a3d');
  const finColor = new THREE.Color('#ffb347');

  const { motion } = kind;
  const skinMaterial = createSkinMaterial(
    swim,
    { uSkin: { value: parts.skin }, uAccent: { value: finColor }, uPaint: paint.uPaint },
    motion,
  );
  skinMaterial.color = bodyColor;
  const finMaterial = createFinMaterial(
    swim,
    {
      uFin: { value: parts.fin },
      uBody: { value: bodyColor },
      uRootMix: { value: kind.finRootMix },
    },
    motion,
  );
  finMaterial.color = finColor;
  const eyeMaterial = createEyeMaterial(swim, new THREE.Color(kind.eye.iris), motion);

  const glance = createGlance(swim.uGaze.value);

  return {
    shapes: { body: parts.body, fins: parts.fins, eyes: parts.eyes },
    materials: { skin: skinMaterial, fin: finMaterial, eye: eyeMaterial },
    model: {
      ...paint.model,
      swim: ({ phase, effort, curl, finPhase, puff = 0 }: SwimPose) => {
        swim.uSwim.value.set(phase, effort, curl, finPhase);
        swim.uPuff!.value = puff;
        glance(finPhase);
      },
      setBodyColor: (color: string) => {
        bodyColor.set(color);
      },
      setFinColor: (color: string) => {
        finColor.set(color);
      },
    },
    dispose: () => {
      paint.dispose();
      skinMaterial.dispose();
      finMaterial.dispose();
      eyeMaterial.dispose();
    },
  };
}

export function createRealisticFish(kind: FishKind): Fish3DModel {
  const { shapes, materials, model, dispose } = createFishParts(kind);
  const group = new THREE.Group();
  const body = new THREE.Mesh(shapes.body, materials.skin);
  body.name = 'fish-paintable-body';
  const fins = new THREE.Mesh(shapes.fins, materials.fin);
  fins.name = 'fish-fins';
  const eyes = new THREE.Mesh(shapes.eyes, materials.eye);
  eyes.name = 'fish-eyes';
  group.add(body, eyes, fins);

  // Slight angle in the creator preview.
  group.rotation.y = -0.18;

  return { group, body, ...model, dispose };
}
