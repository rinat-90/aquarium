import * as THREE from 'three';

import type { FishSpeciesId } from '../../config/fishSpecies';
import { createFishModel } from '../Fish3D/createFishModel';

export type ThreeModelFish = {
  group: THREE.Group;
  update: (
    time: number,
    speed: number,
    direction: 'left' | 'right',
    depthVelocity: number,
    horizontalVelocity?: number,
    /** It lies on the sand or sits behind something. */
    isSettled?: boolean,
    /** A pufferfish has blown itself up. */
    isPuffed?: boolean,
  ) => void;
  destroy: () => void;
};

type Movement = {
  /** Tail strokes and side fins, in radians per unit of the swimming clock. */
  strokeRate: number;
  finRate: number;
  /** Fastest turn, in radians per unit of the swimming clock. */
  turnRate: number;
  /** Turns the fish a little towards the glass. */
  towardsViewer: number;
  /** Tips the back towards the glass, to show the shell of a turtle. */
  lean?: number;
  /** Has no front, so it leans to where it drifts instead of turning. */
  drifts?: boolean;
  /** Several fish that each turn on their own, instead of one that turns as a whole. */
  school?: boolean;
  /** How much larger than a fish of the same size it is. */
  scale?: number;
};

const MOVEMENT: Record<FishSpeciesId, Movement> = {
  classic: { strokeRate: 1.7, finRate: 1.1, turnRate: 0.8, towardsViewer: 0.08 },
  angelfish: { strokeRate: 1.15, finRate: 1, turnRate: 0.68, towardsViewer: 0.08 },
  guppy: { strokeRate: 2.3, finRate: 1.6, turnRate: 0.95, towardsViewer: 0.08 },
  clownfish: { strokeRate: 2, finRate: 1.9, turnRate: 0.9, towardsViewer: 0.1 },
  'blue-tang': { strokeRate: 1.5, finRate: 1.7, turnRate: 0.85, towardsViewer: 0.08 },
  betta: { strokeRate: 1.05, finRate: 1.3, turnRate: 0.7, towardsViewer: 0.1 },
  goldfish: { strokeRate: 1.45, finRate: 1.3, turnRate: 0.65, towardsViewer: 0.16 },
  'neon-tetras': {
    strokeRate: 2.7,
    finRate: 1.8,
    turnRate: 1.2,
    towardsViewer: 0.08,
    school: true,
    scale: 1.3,
  },
  shark: { strokeRate: 1.1, finRate: 0.8, turnRate: 0.6, towardsViewer: 0.14, scale: 1.65 },
  stingray: {
    strokeRate: 0.95,
    finRate: 0.8,
    turnRate: 0.5,
    towardsViewer: 0.3,
    lean: 0.55,
    scale: 1.35,
  },
  octopus: { strokeRate: 0.62, finRate: 0.75, turnRate: 0.5, towardsViewer: 0.4, scale: 1.1 },
  turtle: {
    strokeRate: 0.62,
    finRate: 0.8,
    turnRate: 0.5,
    towardsViewer: 0.3,
    lean: 0.4,
    scale: 1.25,
  },
  jellyfish: { strokeRate: 0.72, finRate: 0.55, turnRate: 0.5, towardsViewer: 0, drifts: true },
  seahorse: { strokeRate: 0.6, finRate: 3.4, turnRate: 0.6, towardsViewer: 0.25 },
  'sea-dragon': { strokeRate: 0.55, finRate: 1.5, turnRate: 0.42, towardsViewer: 0.14, scale: 1.5 },
  lionfish: { strokeRate: 0.8, finRate: 0.62, turnRate: 0.5, towardsViewer: 0.2, scale: 1.25 },
  pufferfish: { strokeRate: 1.3, finRate: 2.8, turnRate: 0.7, towardsViewer: 0.34, scale: 1.15 },
  // Finny's face is on the front, so show more of it.
  finny: { strokeRate: 2.8, finRate: 1, turnRate: 0.8, towardsViewer: 0.42 },
};

/** The most a fish turns away from its side view when it swims in depth. */
const MAX_DEPTH_TURN = 0.55;
/** How far the body bends in the fastest turn. */
const TURN_CURL = 0.75;

export function createThreeModelFish(
  bodyColor: string,
  finColor: string,
  paintImage?: string,
  size = 1,
  species: FishSpeciesId = 'classic',
): ThreeModelFish {
  const { fish: model, finny } = createFishModel(species, bodyColor, finColor, paintImage);
  const {
    strokeRate,
    finRate,
    turnRate,
    towardsViewer,
    lean = 0,
    drifts = false,
    school = false,
    scale = 1,
  } = MOVEMENT[species];

  model.group.scale.setScalar(0.38 * size * scale);

  // No two fish of a kind move in step.
  let strokePhase = Math.random() * Math.PI * 2;
  let finPhase = Math.random() * Math.PI * 2;
  const pace = 0.9 + Math.random() * 0.2;
  const glideOffset = Math.random() * Math.PI * 2;

  let lastTime: number | null = null;
  let effort = 0.6;
  let facing: 'left' | 'right' | null = null;
  // 0 faces right and PI faces left.
  let yaw = 0;
  let depthTurn = 0;
  let curl = 0;
  let rest = 0;
  let puff = 0;
  let driftX = 0;
  let driftZ = 0;

  const update: ThreeModelFish['update'] = (
    time,
    speed,
    direction,
    depthVelocity,
    horizontalVelocity,
    isSettled = false,
    isPuffed = false,
  ) => {
    // The clock already runs faster for a faster fish.
    const delta = lastTime === null ? 0 : THREE.MathUtils.clamp(time - lastTime, 0, 0.3);
    lastTime = time;
    const ease = (rate: number) => 1 - Math.exp(-rate * delta);

    if (finny) {
      // Finny's own bobbing is for the preview; here the aquarium moves the fish.
      const { y } = model.group.position;
      const { z } = model.group.rotation;
      finny.update(time);
      model.group.position.y = y;
      model.group.rotation.z = z;
    }

    // Swim in bursts: a few strong strokes, then a glide.
    const glide = 0.5 + 0.5 * Math.sin(time * 0.45 * pace + glideOffset);
    const wanted = THREE.MathUtils.clamp(speed, 0.35, 1.6) * THREE.MathUtils.lerp(0.4, 1, glide);
    rest += ((isSettled ? 1 : 0) - rest) * ease(0.5);
    effort += (wanted - effort) * ease(2.5);
    strokePhase = (strokePhase + delta * strokeRate * pace * (0.55 + effort * 0.5)) % (Math.PI * 2);
    finPhase += delta * finRate * pace;
    // It swallows water in a few gulps, and lets it out slowly.
    puff += ((isPuffed ? 1 : 0) - puff) * ease(isPuffed ? 1.5 : 0.4);
    // At rest only a slow breath is left of the strokes.
    const strength = effort * (1 - rest * 0.88);

    if (drifts) {
      driftX += (THREE.MathUtils.clamp(horizontalVelocity ?? 0, -1, 1) - driftX) * ease(0.6);
      driftZ += (THREE.MathUtils.clamp(depthVelocity, -1, 1) - driftZ) * ease(0.6);
      // Sways around its own middle, so both painted sides come into view.
      model.group.rotation.set(
        0.12 + driftZ * 0.35,
        Math.sin(time * 0.06 * pace + glideOffset) * 0.7,
        -driftX * 0.55,
      );
      model.swim({ phase: strokePhase, effort, curl: 0, finPhase });
      return;
    }

    // Changing sides needs a clear sideways speed, so a fish that swims mostly
    // in depth does not flip back and forth.
    if (facing === null) {
      facing = direction;
      yaw = facing === 'left' ? Math.PI : 0;
    } else if (horizontalVelocity === undefined || Math.abs(horizontalVelocity) > 0.08) {
      facing = direction;
    }
    const target = facing === 'left' ? Math.PI : 0;
    const maxStep = turnRate * delta;
    const step = THREE.MathUtils.clamp((target - yaw) * ease(1.6), -maxStep, maxStep);
    yaw += step;

    const sideways = Math.max(0.25, Math.abs(horizontalVelocity ?? 1));
    const wantedDepthTurn = THREE.MathUtils.clamp(
      Math.atan2(depthVelocity, sideways) * 0.8,
      -MAX_DEPTH_TURN,
      MAX_DEPTH_TURN,
    );
    depthTurn += (wantedDepthTurn - depthTurn) * ease(0.9);
    // Turning by way of PI/2 shows the tail; cos() swaps the side with the heading.
    const heading = yaw - Math.cos(yaw) * (depthTurn + towardsViewer);

    const turning = delta > 0 ? step / delta / turnRate : 0;
    curl += (turning * TURN_CURL - curl) * ease(2.2);
    if (school) {
      // Their places stay; only the fish turn.
      const pitch = model.group.rotation.z;
      model.group.rotation.set(0, 0, 0);
      model.swim({ phase: strokePhase, effort, curl, finPhase, heading, pitch });
      return;
    }

    model.group.rotation.y = heading;
    // Lean into the turn.
    model.group.rotation.x = lean * (1 - rest * 0.8) - curl * 0.14;

    model.swim({ phase: strokePhase, effort: strength, curl, finPhase, puff });
  };

  return { group: model.group, update, destroy: model.dispose };
}
