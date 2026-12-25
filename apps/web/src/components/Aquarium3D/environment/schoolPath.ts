/** The way a school of small fish takes, and where each of its fish swims. */
export type SchoolPoint = { x: number; y: number; z: number };

export type SchoolWater = {
  /** Half of the width that is on screen, at the depth of the school. */
  halfWidth: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
};

/** Units per second. */
const SPEED = 1.15;
/** Radians per second. Sharper turns would tear the school apart. */
const MAX_TURN = 0.55;
/** Radians. */
const MAX_TURN_BY_SHORTEST_WAY = 1.9;
const MAX_CLIMB = 0.2;
/**
 * A turn needs some room in front of the water of the school. It never takes more
 * than this, or the fish at the edge would come in among those of the aquarium.
 */
export const TURNING_ROOM = 1.2;
/** A school this far from its place on another screen starts there anew. */
const FAR_OFF = 3;
const TRAIL_SECONDS_PER_STEP = 0.15;
const TRAIL_STEPS = 72;

/** Seconds that the last fish may swim behind the first. */
export const LONGEST_LAG = (TRAIL_STEPS - 3) * TRAIL_SECONDS_PER_STEP;

/**
 * One point leads and leaves a trail. Every fish follows the trail a little later,
 * so the school streams around its turns the way a real one does.
 */
export function createSchoolPath(
  water: SchoolWater,
  random: () => number = Math.random,
  from: 'left' | 'right' = 'left',
) {
  const side = from === 'left' ? -1 : 1;
  const between = (min: number, max: number) => min + (max - min) * random();

  // It starts out of sight and swims in.
  const lead: SchoolPoint = {
    x: side * (water.halfWidth + 3),
    y: between(water.minY, water.maxY),
    z: between(water.minZ, water.maxZ),
  };
  let heading = side < 0 ? 0 : Math.PI;
  let turning = 0;
  let climb = 0;
  let toward = -side;
  const goal: SchoolPoint = { ...lead };

  const chooseGoal = () => {
    // Often it turns in sight. Sometimes it leaves for a while and comes back.
    goal.x = toward * water.halfWidth * between(0.35, 1.3);
    goal.y = between(water.minY, water.maxY);
    goal.z = between(water.minZ, water.maxZ);
    toward = -toward;
  };
  chooseGoal();

  // Newest first. Filled as if it had always been swimming straight.
  const trail = Array.from({ length: TRAIL_STEPS }, (_, step) => ({
    x: lead.x + side * step * SPEED * TRAIL_SECONDS_PER_STEP,
    y: lead.y,
    z: lead.z,
  }));
  let sinceStep = 0;

  /** What is left to make up for to be where another screen shows the school. */
  const missing: SchoolPoint = { x: 0, y: 0, z: 0 };

  const move = (seconds: number) => {
    const dx = goal.x - lead.x;
    const dz = goal.z - lead.z;
    if (dx * dx + dz * dz < 9) chooseGoal();

    const wanted = Math.atan2(goal.z - lead.z, goal.x - lead.x);
    let difference = Math.atan2(Math.sin(wanted - heading), Math.cos(wanted - heading));
    if (Math.abs(difference) > MAX_TURN_BY_SHORTEST_WAY) {
      // To turn around, use the side with more room. The other one leads into the tank.
      const room = (water.minZ + water.maxZ) / 2 - lead.z;
      difference = Math.abs(difference) * (room * Math.cos(heading) < 0 ? -1 : 1);
    }
    const turn = Math.max(-MAX_TURN, Math.min(MAX_TURN, difference * 0.6));
    const ease = 1 - Math.exp(-1.6 * seconds);
    turning += (turn - turning) * ease;
    heading += turning * seconds;

    const slope = Math.max(-MAX_CLIMB, Math.min(MAX_CLIMB, (goal.y - lead.y) * 0.12));
    climb += (slope - climb) * ease;

    lead.x += Math.cos(heading) * SPEED * seconds;
    // Toward the glass it slows down gently, until it has turned.
    const ahead = Math.sin(heading) * SPEED * seconds;
    const taken = Math.max(0, lead.z - water.maxZ) / TURNING_ROOM;
    lead.z += ahead > 0 ? ahead * Math.max(0, 1 - taken) : ahead;
    lead.y += climb * SPEED * seconds;

    // Slowly, so that nobody sees the school being moved.
    const share = 1 - Math.exp(-2 * seconds);
    for (const axis of ['x', 'y', 'z'] as const) {
      const step = missing[axis] * share;
      lead[axis] += step;
      missing[axis] -= step;
    }
  };

  return {
    setWater(next: SchoolWater) {
      water = next;
    },

    /** Where the school is and where it goes, for other screens. Widths are shares. */
    describe(): number[] {
      const { halfWidth } = water;
      return [
        lead.x / halfWidth,
        lead.y,
        lead.z,
        heading,
        turning,
        climb,
        goal.x / halfWidth,
        goal.y,
        goal.z,
        toward,
      ];
    },

    /** Swims like the school that another screen described. */
    follow(told: readonly number[]) {
      if (told.length !== 10) return;
      const x = told[0] * water.halfWidth;
      const [, y, z] = told;
      [, , , heading, turning, climb] = told;
      goal.x = told[6] * water.halfWidth;
      [, , , , , , , goal.y, goal.z, toward] = told;

      missing.x = x - lead.x;
      missing.y = y - lead.y;
      missing.z = z - lead.z;
      if (Math.hypot(missing.x, missing.y, missing.z) < FAR_OFF) return;

      missing.x = missing.y = missing.z = 0;
      Object.assign(lead, { x, y, z });
      trail.forEach((point, step) => {
        const behind = step * SPEED * TRAIL_SECONDS_PER_STEP;
        point.x = x - Math.cos(heading) * behind;
        point.y = y;
        // It came along its own water, not out of the tank or the far haze.
        point.z = Math.max(water.minZ, Math.min(water.maxZ, z - Math.sin(heading) * behind));
      });
    },

    update(seconds: number) {
      let left = seconds;
      while (left > 0) {
        const part = Math.min(left, TRAIL_SECONDS_PER_STEP - sinceStep);
        move(part);
        sinceStep += part;
        left -= part;
        if (sinceStep >= TRAIL_SECONDS_PER_STEP - 1e-6) {
          sinceStep = 0;
          // The oldest point is used again, so nothing is left for the garbage collector.
          const point = trail.pop()!;
          point.x = lead.x;
          point.y = lead.y;
          point.z = lead.z;
          trail.unshift(point);
        }
      }
    },

    /** Where the leader was this many seconds ago. */
    at(lag: number, target: SchoolPoint): SchoolPoint {
      // One step late, so that there is always a newer point to bend toward.
      const place = Math.max(0, Math.min(LONGEST_LAG, lag)) / TRAIL_SECONDS_PER_STEP;
      const along = place + 1 - sinceStep / TRAIL_SECONDS_PER_STEP;
      const index = Math.min(TRAIL_STEPS - 3, Math.max(0, Math.floor(along)));
      const t = Math.min(1, along - index);
      const a = trail[index];
      const b = trail[index + 1];
      const c = trail[index + 2];
      // A curve through the middles of the trail has no corners.
      const u = 0.5 * (1 - t) * (1 - t);
      const w = 0.5 * t * t;
      const v = 1 - u - w;
      target.x = a.x * u + b.x * v + c.x * w;
      target.y = a.y * u + b.y * v + c.y * w;
      target.z = a.z * u + b.z * v + c.z * w;
      return target;
    },
  };
}
