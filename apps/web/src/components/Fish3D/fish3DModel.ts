import type * as THREE from 'three';

export type SwimPose = {
  /** Phase of the tail stroke, in radians. */
  phase: number;
  /** 0 is still, 1 is an ordinary stroke. */
  effort: number;
  /** How far a turn bends the body, and to which side. */
  curl: number;
  /** Phase of the paddling side fins, in radians. */
  finPhase: number;
  /** Where a school swims, 0 to the right and PI to the left, and how far its noses point up. */
  heading?: number;
  pitch?: number;
  /** How far a pufferfish has blown itself up, from 0 to 1. */
  puff?: number;
};

export type Fish3DModel = {
  group: THREE.Group;
  body: THREE.Mesh;
  paintCanvas: HTMLCanvasElement;
  paintTexture: THREE.CanvasTexture;
  /** Which way to flip a point of the paint canvas to get the other side of the fish. */
  mirrorPaint: 'horizontal' | 'vertical';
  /** Puts the paint canvas on the body. Not done until there is something on it. */
  showPaint: () => void;
  swim: (pose: SwimPose) => void;
  setBodyColor: (color: string) => void;
  setFinColor: (color: string) => void;
  /** Resolves when the fish shows the image, or when it could not be loaded. */
  setPaintImage: (image?: string) => Promise<void>;
  /** Shows one fish of a school alone and large, to paint on. */
  showCloseUp?: (closeUp: boolean) => void;
  dispose: () => void;
};
