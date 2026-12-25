import * as THREE from 'three';
import type { ReefAssetId } from '../../../features/aquarium-customization/reefAssets';
import { createRandom } from './meshBuilder';
import type { LidUniforms, ReefMotion, WalkUniforms } from './reefMaterial';

/** Seconds of one round. A chest is open when the aquarium opens, as in the still pictures. */
const LID = { closing: 10, closed: 14, bubbling: 19.5, opening: 21, opened: 22.6, round: 27 };
/** How far the lid leans back when it is open, in radians. */
const LID_OPEN_ANGLE = 1.15;

/** From 0, closed, to 1, open. */
export function lidOpenness(seconds: number): number {
  const time = seconds % LID.round;
  if (time < LID.closing) return 1;
  // It sinks shut, held back by the water.
  if (time < LID.closed) {
    return 1 - THREE.MathUtils.smootherstep(time, LID.closing, LID.closed);
  }
  // Trapped air makes it tremble before it swings open.
  if (time < LID.bubbling) return 0;
  if (time < LID.opening) return 0.035 * Math.abs(Math.sin((time - LID.bubbling) * 7));
  if (time < LID.opened) {
    const rest = 1 - (time - LID.opening) / (LID.opened - LID.opening);
    return 1 - rest ** 3;
  }
  // The heavy lid swings back a little before it rests.
  const settling = time - LID.opened;
  return 1 - 0.05 * Math.sin(settling * 3.2) * Math.exp(-settling * 1.6);
}

/** Bubbles that leave the chest in a second. */
function airFlow(seconds: number): number {
  const time = seconds % LID.round;
  if (time > LID.bubbling && time < LID.opening) return 3;
  if (time > LID.opening && time < LID.opened) return 17;
  return 0;
}

export type MoverContext = {
  deltaTime: number;
  /** From 0 by day to 1 in the evening, when everything slows down. */
  calm: number;
  releaseBubble: (x: number, y: number, z: number, size: number) => void;
};

export type MoverPlace = {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotation: number;
  /** The sand this far to the side, as a share of the screen width. */
  groundAt?: (shift: number) => { x: number; y: number };
};

export type Mover = {
  /** Called when the object is put somewhere, also when nothing changed. */
  place(next: MoverPlace): void;
  update(context: MoverContext): void;
  /** What it does now, for other screens, and doing what another screen described. */
  describe(): number[];
  follow(told: readonly number[]): void;
};

/** Messages from another screen are a little late. Smaller differences are only that. */
const LID_TOLERANCE_SECONDS = 0.4;
/** A crab waits for the other screen to say where it goes next. */
const CRAB_WAIT_SECONDS = 1;

function createLidMover(uniforms: LidUniforms, seed: number): Mover {
  const random = createRandom(seed);
  // Two chests in one tank do not open together. All of them start open.
  let time = random.between(0, LID.closing * 0.8);
  let air = 0;
  let home: MoverPlace | null = null;

  return {
    place(next) {
      home = next;
    },
    update({ deltaTime, releaseBubble }) {
      time = (time + deltaTime) % LID.round;
      uniforms.uLid.value = lidOpenness(time) * LID_OPEN_ANGLE;

      air += airFlow(time) * deltaTime;
      while (air >= 1 && home) {
        air -= 1;
        const side = random.between(-0.42, 0.42) * home.scale;
        const front = random.between(0.1, 0.3) * home.scale;
        const turn = home.rotation;
        releaseBubble(
          home.x + side * Math.cos(turn) + front * Math.sin(turn),
          home.y + 0.46 * home.scale,
          home.z - side * Math.sin(turn) + front * Math.cos(turn),
          random.between(0.05, 0.08) + random() ** 3 * 0.12,
        );
      }
    },
    describe: () => [time],
    follow([told]) {
      if (told === undefined) return;
      const apart = Math.abs(told - time);
      // The end of one round is next to the start of the other.
      if (Math.min(apart, LID.round - apart) > LID_TOLERANCE_SECONDS) time = told % LID.round;
    },
  };
}

/** How far a crab goes from its place, as a share of the screen width. */
const CRAB_RANGE = 0.075;
const CRAB_SPEED = 0.021;

function createCrabMover(uniforms: WalkUniforms, group: THREE.Object3D, seed: number): Mover {
  const random = createRandom(seed);
  let home: MoverPlace | null = null;
  let shift = 0;
  let goal = 0;
  let speed = 0;
  let pause = random.between(1, 4);

  return {
    place(next) {
      // Put down somewhere else: start from there.
      if (home && Math.hypot(home.x - next.x, home.z - next.z) > 0.001) {
        shift = 0;
        goal = 0;
        speed = 0;
      }
      home = next;
    },
    update({ deltaTime, calm }) {
      if (!home?.groundAt) return;
      const left = goal - shift;
      if (pause > 0) {
        pause -= deltaTime * (1 - calm * 0.5);
        if (pause <= 0) {
          // Mostly short scuttles, now and then a longer one.
          const far = random() < 0.35 ? CRAB_RANGE : CRAB_RANGE * 0.45;
          goal = THREE.MathUtils.clamp(
            shift + random.between(0.35, 1) * far * (random() < 0.5 ? -1 : 1),
            -CRAB_RANGE,
            CRAB_RANGE,
          );
        }
      } else if (Math.abs(left) < 0.0006) {
        pause = random.between(2.5, 8);
      }

      // Starts quickly and brakes before it stops.
      const topSpeed = pause > 0 ? 0 : CRAB_SPEED * (1 - calm * 0.45);
      const wanted = Math.sign(left) * Math.min(topSpeed, Math.abs(left) * 4);
      speed += (wanted - speed) * (1 - Math.exp(-9 * deltaTime));
      shift += speed * deltaTime;

      const ground = home.groundAt(shift);
      const moved = ground.x - group.position.x;
      group.position.set(ground.x, ground.y, home.z);
      // The feet stay where they stand: the legs swing by the distance walked.
      uniforms.uGait.value = (uniforms.uGait.value + moved / home.scale) % 1000;
      const isWalking = THREE.MathUtils.smoothstep(Math.abs(speed), 0.0004, CRAB_SPEED * 0.4);
      uniforms.uWalk.value += (isWalking - uniforms.uWalk.value) * (1 - Math.exp(-8 * deltaTime));
    },
    describe: () => [shift, goal, pause],
    follow([toldShift, toldGoal, toldPause]) {
      if (toldPause === undefined) return;
      goal = THREE.MathUtils.clamp(toldGoal, -CRAB_RANGE, CRAB_RANGE);
      pause = toldPause > 0 ? toldPause + CRAB_WAIT_SECONDS : 0;
      const missing = THREE.MathUtils.clamp(toldShift, -CRAB_RANGE, CRAB_RANGE) - shift;
      // It walks at the same speed as there, so it only has to make up for the delay.
      shift += Math.abs(missing) > CRAB_RANGE / 3 ? missing : missing * 0.2;
    },
  };
}

/** The few objects that do more than sway in the current. */
export function reefMotionOf(type: ReefAssetId): ReefMotion['kind'] | undefined {
  if (type === 'treasure-chest') return 'lid';
  if (type === 'crab') return 'walk';
  return undefined;
}

export function createMover(
  motion: ReefMotion | undefined,
  group: THREE.Object3D,
  seed: number,
): Mover | undefined {
  if (motion?.kind === 'lid') return createLidMover(motion.uniforms, seed);
  if (motion?.kind === 'walk') return createCrabMover(motion.uniforms, group, seed);
  return undefined;
}
