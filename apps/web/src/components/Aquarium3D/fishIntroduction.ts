import * as THREE from 'three';

type Point = { x: number; y: number; z: number };
type FishDirection = 'left' | 'right';

// Seconds: the fish drops in and swims up to the glass, stays, then joins the others.
const ARRIVE = 2.6;
const LEAVE_AT = 7.2;
const END = 10;
const CAPTION_AT = 1.7;
/** For reading the speed off the path. */
const STEP = 0.02;

/** Moving a whole aquarium must not keep the TV busy for minutes. */
export const MAX_WAITING = 5;

/** How much of the screen's width a fish takes when it stands at the glass. */
const SCREEN_SHARE = 0.27;
const CLOSEST = 4;
const FARTHEST = 7.5;

/** Where one fish enters and where it stops, for one screen shape. */
export type IntroductionShot = {
  start: Point;
  bend: Point;
  front: Point;
  heading: FishDirection;
};

export type IntroductionPose = {
  position: Point;
  velocity: Point;
  direction: FishDirection;
  /** Nose up or down, in radians. */
  pitch: number;
  /** Still dropping in from the surface. */
  diving: boolean;
};

export function planShot(
  camera: THREE.PerspectiveCamera,
  fish: { width: number; height: number },
  heading: FishDirection,
): IntroductionShot {
  camera.updateMatrixWorld();
  const pointAt = (x: number, y: number, distance: number): Point => {
    const { origin, direction } = new THREE.Ray(
      camera.position.clone(),
      new THREE.Vector3(x, y, 0.5).unproject(camera).sub(camera.position),
    );
    const forward = camera.getWorldDirection(new THREE.Vector3());
    return origin.addScaledVector(direction, distance / direction.dot(forward));
  };

  const halfTall = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const distance = THREE.MathUtils.clamp(
    Math.max(
      fish.width / (SCREEN_SHARE * 2 * halfTall * camera.aspect),
      // Tall fish must leave room for the caption.
      fish.height / (0.42 * 2 * halfTall),
    ),
    CLOSEST,
    FARTHEST,
  );
  const side = heading === 'right' ? -1 : 1;
  // Far enough above the screen to be out of sight before it drops in.
  const above = 1 + fish.width / (halfTall * (distance + 1.5));
  return {
    start: pointAt(side * 0.62, above, distance + 1.5),
    bend: pointAt(side * 0.5, -0.35, distance + 0.8),
    front: pointAt(0, 0.1, distance),
    heading,
  };
}

const ease = (t: number) => t * t * (3 - 2 * t);

/** The place of the fish at this moment. `home` is where it swims in the tank. */
export function introductionPosition(shot: IntroductionShot, time: number, home: Point): Point {
  const { start, bend, front } = shot;
  if (time < ARRIVE) {
    // Falls in fast, then the water slows it down.
    const t = 1 - (1 - time / ARRIVE) ** 2;
    const mix = (a: number, b: number, c: number) =>
      (1 - t) * (1 - t) * a + 2 * t * (1 - t) * b + t * t * c;
    return {
      x: mix(start.x, bend.x, front.x),
      y: mix(start.y, bend.y, front.y),
      z: mix(start.z, bend.z, front.z),
    };
  }
  const t = ease(THREE.MathUtils.clamp((time - LEAVE_AT) / (END - LEAVE_AT), 0, 1));
  const hover = Math.sin((time - ARRIVE) * 1.4) * 0.05;
  return {
    x: THREE.MathUtils.lerp(front.x, home.x, t),
    y: THREE.MathUtils.lerp(front.y + hover, home.y, t),
    z: THREE.MathUtils.lerp(front.z, home.z, t),
  };
}

/**
 * Introduces new fish one at a time. The others wait out of sight, so each
 * drawing gets its own moment. `onCaption` says whose name to show.
 */
export function createFishIntroductions(onCaption: (fishId: string | null) => void) {
  const waiting: string[] = [];
  /** In the queue, but their picture is not here yet. */
  const loading = new Set<string>();
  let current: {
    id: string;
    time: number;
    shot: IntroductionShot | null;
    leaving: FishDirection | null;
  } | null = null;
  let captioned: string | null = null;

  const setCaption = (id: string | null) => {
    if (captioned === id) return;
    captioned = id;
    onCaption(id);
  };

  return {
    /** False when too many are waiting: the fish then simply swims in the tank. */
    add(id: string, isLoading = false): boolean {
      if (waiting.length >= MAX_WAITING) return false;
      waiting.push(id);
      if (isLoading) loading.add(id);
      return true;
    },

    loaded(id: string) {
      loading.delete(id);
    },

    remove(id: string) {
      loading.delete(id);
      const index = waiting.indexOf(id);
      if (index >= 0) waiting.splice(index, 1);
      if (current?.id === id) {
        current = null;
        setCaption(null);
      }
    },

    clear() {
      waiting.length = 0;
      loading.clear();
      current = null;
      setCaption(null);
    },

    isWaiting: (id: string) => waiting.includes(id),
    isIntroducing: (id: string) => current?.id === id,

    update(deltaTime: number) {
      if (current) {
        current.time += deltaTime;
        if (current.time >= END) current = null;
      }
      // A drawing takes longer to load than a 3D fish, but keeps its place in the queue.
      if (!current && !loading.has(waiting[0]!)) {
        const id = waiting.shift();
        if (id !== undefined) current = { id, time: 0, shot: null, leaving: null };
      }
      const showsCaption = current && current.time >= CAPTION_AT && current.time < LEAVE_AT;
      setCaption(showsCaption && current ? current.id : null);
    },

    /** How to draw the introduced fish now. */
    pose(plan: () => IntroductionShot, home: Point): IntroductionPose | null {
      if (!current) return null;
      const { time } = current;
      const shot = (current.shot ??= plan());
      // Chosen once, so the fish does not turn back when the simulation does.
      if (time >= LEAVE_AT) current.leaving ??= home.x < shot.front.x ? 'left' : 'right';

      const position = introductionPosition(shot, time, home);
      const next = introductionPosition(shot, time + STEP, home);
      const velocity = {
        x: (next.x - position.x) / STEP,
        y: (next.y - position.y) / STEP,
        z: (next.z - position.z) / STEP,
      };
      const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
      const steepness = Math.atan2(velocity.y, Math.max(0.4, Math.hypot(velocity.x, velocity.z)));
      return {
        position,
        velocity,
        direction: current.leaving ?? shot.heading,
        pitch: THREE.MathUtils.clamp(steepness * Math.min(1, speed / 1.5), -0.8, 0.8),
        diving: time < ARRIVE * 0.55,
      };
    },
  };
}
