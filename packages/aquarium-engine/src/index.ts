import type { Fish, Food, Vector3 } from '@aquarium/types';
import {
  planHiding,
  planRest,
  wayAside,
  type HidingPlace,
  type RestingPlaces,
  type StayStep,
} from './company';
import { fishCharacter, hashString, seededRandom, type FishCharacter } from './character';

import {
  CATCH_UP_RATE,
  CATCH_UP_SPEED,
  FOLLOWING_SECONDS,
  LONGEST_GUESS_SECONDS,
  MOVEMENT_FLAGS,
  movementKey,
  rounded,
  type AquariumMovement,
} from './following';

export type { HidingPlace, RestingPlaces } from './company';
export type { AquariumMovement } from './following';

export type FishSpecies =
  | 'basic'
  | 'angelfish'
  | 'guppy'
  | 'betta'
  | 'goldfish'
  | 'neon-tetras'
  | 'finny'
  | 'shark'
  | 'stingray'
  | 'octopus'
  | 'turtle'
  | 'jellyfish'
  | 'seahorse'
  | 'sea-dragon'
  | 'lionfish'
  | 'pufferfish';

/** The engine's own word for a kind; it moves the kinds it does not know alike. */
export function toEngineSpecies(kind: string): FishSpecies {
  return Object.hasOwn(SPECIES_TRAITS, kind) ? (kind as FishSpecies) : 'basic';
}

export type SwimArea = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

export type AquariumOptions = {
  width: number;
  height: number;
  depth: number;
};

type FishPersonality = {
  cruiseSpeed: number;
  turnResponsiveness: number;
  verticalRange: number;
  depthRange: number;
  foodExcitement: number;
};

/** The least of a trait, and how much more of it one animal may have than another. */
type Trait = [least: number, spread: number];

type SpeciesTraits = {
  cruiseSpeed: Trait;
  turnResponsiveness: Trait;
  verticalRange: Trait;
  depthRange: Trait;
  foodExcitement: Trait;
  /** Seconds before the first pause and between pauses, and the length of a pause. */
  pause: { first: number; between: number; length: Trait };
  /** How strongly it keeps near the sand, from 0 to 1. */
  low?: number;
  /** Spends time on the floor: seconds to the first stay, and from one to the next. */
  stays?: { hides: boolean; first: Trait; between: Trait; lift: number };
  /** Small fish make way for it. */
  isBig?: boolean;
  /** Goes its own way when a big animal comes by. */
  keepsCourse?: boolean;
  /** Blows itself up when it is touched or when a big animal comes close. */
  puffs?: boolean;
  /** How much of a fish's speed it reaches when touched. */
  dash: number;
};

const BASIC_TRAITS: SpeciesTraits = {
  cruiseSpeed: [0.9, 0.3],
  turnResponsiveness: [0.95, 0.35],
  verticalRange: [0.75, 0.55],
  depthRange: [0.75, 0.55],
  foodExcitement: [1.2, 0.3],
  pause: { first: 10, between: 11, length: [1.2, 2.5] },
  dash: 1,
};

const SPECIES_TRAITS: Record<FishSpecies, SpeciesTraits> = {
  basic: BASIC_TRAITS,
  finny: BASIC_TRAITS,
  angelfish: {
    cruiseSpeed: [0.68, 0.18],
    turnResponsiveness: [0.52, 0.18],
    verticalRange: [0.35, 0.3],
    depthRange: [0.5, 0.35],
    foodExcitement: [1.35, 0.3],
    pause: { first: 6, between: 7, length: [2.5, 2.5] },
    dash: 1,
  },
  // Guppies cruise actively, turn quickly and explore smaller areas.
  guppy: {
    cruiseSpeed: [1.02, 0.28],
    turnResponsiveness: [1.15, 0.35],
    verticalRange: [0.65, 0.35],
    depthRange: [0.85, 0.35],
    foodExcitement: [1.5, 0.3],
    pause: { first: 5, between: 5, length: [0.7, 1.2] },
    dash: 1,
  },
  // Glides slowly and often stops to spread its fins.
  betta: {
    cruiseSpeed: [0.56, 0.18],
    turnResponsiveness: [0.6, 0.2],
    verticalRange: [0.7, 0.4],
    depthRange: [0.5, 0.35],
    foodExcitement: [1.35, 0.3],
    pause: { first: 5, between: 6, length: [2.5, 3] },
    dash: 0.9,
  },
  // Round and unhurried, but always hungry.
  goldfish: {
    cruiseSpeed: [0.66, 0.2],
    turnResponsiveness: [0.62, 0.2],
    verticalRange: [0.85, 0.45],
    depthRange: [0.7, 0.4],
    foodExcitement: [1.45, 0.3],
    pause: { first: 7, between: 8, length: [1.5, 2.5] },
    dash: 0.8,
  },
  // Always on the move, together.
  'neon-tetras': {
    cruiseSpeed: [0.95, 0.25],
    turnResponsiveness: [0.95, 0.3],
    verticalRange: [0.5, 0.3],
    depthRange: [0.8, 0.35],
    foodExcitement: [1.4, 0.3],
    pause: { first: 7, between: 8, length: [0.8, 1.4] },
    dash: 1.1,
  },
  // A calm giant: it hardly ever stops, and hunts nobody.
  shark: {
    cruiseSpeed: [0.88, 0.2],
    turnResponsiveness: [0.46, 0.14],
    verticalRange: [0.7, 0.4],
    depthRange: [0.8, 0.4],
    foodExcitement: [1.15, 0.25],
    pause: { first: 40, between: 40, length: [0.6, 0.8] },
    isBig: true,
    dash: 0.85,
  },
  // Glides over the sand.
  stingray: {
    cruiseSpeed: [0.66, 0.18],
    turnResponsiveness: [0.44, 0.14],
    verticalRange: [0.6, 0.35],
    depthRange: [0.7, 0.35],
    foodExcitement: [1.05, 0.25],
    pause: { first: 12, between: 14, length: [2, 2.5] },
    low: 0.5,
    stays: { hides: false, first: [7, 9], between: [45, 22], lift: 0.14 },
    keepsCourse: true,
    dash: 0.8,
  },
  // Pushes itself along in short trips and rests between them.
  octopus: {
    cruiseSpeed: [0.44, 0.16],
    turnResponsiveness: [0.5, 0.18],
    verticalRange: [0.9, 0.45],
    depthRange: [0.5, 0.3],
    foodExcitement: [0.95, 0.2],
    pause: { first: 6, between: 7, length: [2.5, 3] },
    low: 0.3,
    stays: { hides: true, first: [5, 8], between: [48, 20], lift: 0.62 },
    keepsCourse: true,
    dash: 0.9,
  },
  // Long, calm lines with wide turns.
  turtle: {
    cruiseSpeed: [0.72, 0.18],
    turnResponsiveness: [0.42, 0.14],
    verticalRange: [0.9, 0.5],
    depthRange: [0.7, 0.4],
    foodExcitement: [1.05, 0.25],
    pause: { first: 12, between: 14, length: [1.5, 2] },
    keepsCourse: true,
    dash: 0.75,
  },
  // Rises and sinks more than it travels.
  jellyfish: {
    cruiseSpeed: [0.36, 0.14],
    turnResponsiveness: [0.4, 0.15],
    verticalRange: [1.9, 0.8],
    depthRange: [0.5, 0.3],
    foodExcitement: [0.7, 0.15],
    pause: { first: 8, between: 9, length: [1.5, 2] },
    keepsCourse: true,
    dash: 0.4,
  },
  // A slow swimmer that hovers between short trips.
  seahorse: {
    cruiseSpeed: [0.36, 0.14],
    turnResponsiveness: [0.6, 0.2],
    verticalRange: [0.9, 0.4],
    depthRange: [0.45, 0.3],
    foodExcitement: [0.8, 0.2],
    pause: { first: 4, between: 5, length: [3, 3] },
    dash: 0.5,
  },
  // Drifts like a piece of weed.
  'sea-dragon': {
    cruiseSpeed: [0.38, 0.12],
    turnResponsiveness: [0.36, 0.12],
    verticalRange: [0.6, 0.35],
    depthRange: [0.45, 0.3],
    foodExcitement: [0.8, 0.2],
    pause: { first: 7, between: 8, length: [3, 3] },
    low: 0.12,
    keepsCourse: true,
    dash: 0.5,
  },
  // Hangs in the water with its fans open. It has no need to make way for anybody.
  lionfish: {
    cruiseSpeed: [0.46, 0.14],
    turnResponsiveness: [0.45, 0.15],
    verticalRange: [0.65, 0.35],
    depthRange: [0.5, 0.3],
    foodExcitement: [1.05, 0.25],
    pause: { first: 6, between: 7, length: [2.5, 3] },
    low: 0.1,
    keepsCourse: true,
    dash: 0.7,
  },
  // Potters about and looks at everything.
  pufferfish: {
    cruiseSpeed: [0.62, 0.18],
    turnResponsiveness: [0.75, 0.25],
    verticalRange: [0.75, 0.4],
    depthRange: [0.7, 0.35],
    foodExcitement: [1.35, 0.3],
    pause: { first: 5, between: 6, length: [1.5, 2.5] },
    puffs: true,
    dash: 0.55,
  },
};

/** What a character changes in the traits of its kind. */
type CharacterTraits = {
  cruiseSpeed: number;
  turnResponsiveness: number;
  foodExcitement: number;
  /** How often it pauses and how long, compared with others of its kind. */
  pauseEvery: number;
  pauseLength: number;
  /** Where in the depth it likes to swim: -1 at the back, 1 at the glass, 0 anywhere. */
  depth: -1 | 0 | 1;
  /** Seconds to stop after a bite. */
  chewing: number;
  /** Who picks a pellet first. */
  appetite: number;
};

const EVEN_CHARACTER: CharacterTraits = {
  cruiseSpeed: 1,
  turnResponsiveness: 1,
  foodExcitement: 1,
  pauseEvery: 1,
  pauseLength: 1,
  depth: 0,
  chewing: 0.8,
  appetite: 1,
};

const CHARACTER_TRAITS: Record<FishCharacter, CharacterTraits> = {
  shy: { ...EVEN_CHARACTER, cruiseSpeed: 0.92, foodExcitement: 0.85, depth: -1, appetite: 0 },
  playful: {
    ...EVEN_CHARACTER,
    cruiseSpeed: 1.2,
    turnResponsiveness: 1.2,
    pauseEvery: 1.6,
    pauseLength: 0.6,
  },
  dreamy: {
    ...EVEN_CHARACTER,
    cruiseSpeed: 0.68,
    foodExcitement: 0.8,
    pauseEvery: 0.5,
    pauseLength: 1.8,
  },
  brave: { ...EVEN_CHARACTER, cruiseSpeed: 1.06, depth: 1 },
  curious: { ...EVEN_CHARACTER, depth: 1 },
  foodie: { ...EVEN_CHARACTER, foodExcitement: 1.4, chewing: 0.45, appetite: 2 },
};

/** Seconds between two ideas of a fish: the least, and how much longer it may take. */
const VISIT_PAUSE: Trait = [28, 30];
const CHASE_PAUSE: Trait = [18, 22];
const LONGEST_CHASE_SECONDS = 6;
const CAUGHT_DISTANCE = 1.3;
/** On a quiet evening fish have no such ideas. */
const TOO_CALM_TO_PLAY = 0.5;

/** An octopus slips away when a shark comes this close, but not every time. */
const SHARK_NEAR = 3.2;
const HIDE_AGAIN_SECONDS = 40;
/** How long a pufferfish stays round, and how long before a shark can frighten it again. */
const PUFFED_SECONDS = 6;
const PUFF_AGAIN_SECONDS = 30;
/** A stay ends when a leg takes longer than this, for example in a crowd. */
const LONGEST_LEG_SECONDS = 16;
/** How fast an animal comes up from the floor. */
const RISE_SPEED = 1.4;
const ARRIVED_DISTANCE = 0.12;

type Stay = {
  steps: StayStep[];
  step: number;
  place: Vector3;
  /** When this leg began, and when the animal got there. */
  since: number;
  arrivedAt: number | null;
  /** Which way it looks out from behind a decoration. */
  looks?: Fish['direction'];
};

type FishActivity = {
  idleUntil: number;
  nextIdleAt: number;
};

/** Where another screen says an animal is. */
type Led = {
  position: Vector3;
  velocity: Vector3;
  /** How far it gets in a second on this screen, which can be narrower. */
  step: Vector3;
  direction: Fish['direction'];
  settled: boolean;
  puffed: boolean;
  nibbling: boolean;
  at: number;
};

/** A fish that has just been made is put in its place at once. */
const JUST_MADE_SECONDS = 1;

/** Space to keep between a fish of size 1 and the edge of the visible water. */
const VISIBLE_PADDING = { horizontal: 1, vertical: 0.8 };

const FISH_BOUNDS = {
  horizontalPadding: 1.7,
  verticalPadding: 1.55,
  depthPadding: 0.55,
};

/** Children tap fast. More pellets than this would slow a TV down. */
export const MAX_FOOD = 40;

const DEFAULT_SINK_SPEED = 0.35;

const STARTLED_SECONDS = 1.6;
/** How long a fish stays at the glass, and the most it may take in all. */
const GREETING_SECONDS = 2.5;
const LONGEST_GREETING_SECONDS = 9;

export class Aquarium {
  private fish = new Map<string, Fish>();

  private food = new Map<string, Food>();

  private personalities = new Map<string, FishPersonality>();

  private activities = new Map<string, FishActivity>();

  private species = new Map<string, FishSpecies>();

  private elapsedTime = 0;

  private calm = 0;

  private foodSeekProgress = new Map<
    string,
    {
      foodId: string;
      bestDistance: number;
      lastProgressAt: number;
    }
  >();

  private eatingUntil = new Map<string, number>();

  /** When each touched fish goes back to wandering. */
  private reactingUntil = new Map<string, number>();

  /** Greeting fish that have reached the glass. */
  private greeted = new Set<string>();

  private characters = new Map<string, FishCharacter>();

  /** When a curious or playful fish does something on its own next. */
  private nextIdeaAt = new Map<string, number>();

  /** Whom each chasing fish is after. */
  private chased = new Map<string, string>();

  /** Playful fish that come to the glass after they ran away. */
  private comingBack = new Set<string>();

  private restingPlaces: RestingPlaces = { hiding: [], sand: [] };

  /** Animals on the floor or on their way there. */
  private stays = new Map<string, Stay>();

  private nextStayAt = new Map<string, number>();

  private lastStays = new Map<string, { place: Vector3; at: number }>();

  /** When each frightened pufferfish lets the water out again. */
  private puffedUntil = new Map<string, number>();

  /** Animals that another screen moves. */
  private led = new Map<string, Led>();

  private madeAt = new Map<string, number>();

  private followingUntil = -Infinity;

  private options: AquariumOptions;

  private visibleWater: { far: SwimArea; near: SwimArea } | null = null;

  constructor(options: AquariumOptions) {
    this.options = options;
  }

  /**
   * Keep fish and food inside the water people can see. A camera sees more of
   * the far glass than of the near glass, so give the area at both.
   */
  setVisibleWater(far: SwimArea, near: SwimArea) {
    this.visibleWater = { far, near };
  }

  /**
   * The engine knows nothing about decorations, so it is told where an animal can
   * hide or lie down. One whose place is gone swims on.
   */
  setRestingPlaces(places: RestingPlaces) {
    this.restingPlaces = places;
    const same = (a: Vector3, b: Vector3) => this.distance(a, b) < 0.05;
    for (const [id, { place }] of this.stays) {
      const isThere =
        places.hiding.some(({ hidden }) => same(hidden, place)) ||
        places.sand.some((sand) => same(sand, place));
      const fish = this.fish.get(id);
      if (!isThere && fish) this.returnToWandering(fish);
    }
  }

  /** Whether it needs resting places at all. */
  livesOnFloor(id: string): boolean {
    return this.getTraits(id).stays !== undefined;
  }

  /** Whether it has settled on the sand or behind something, not just heads there. */
  isSettled(id: string): boolean {
    const led = this.led.get(id);
    if (led) return led.settled;
    const stay = this.stays.get(id);
    return Boolean(stay && stay.arrivedAt !== null && stay.steps[stay.step].seconds > 0);
  }

  /**
   * From 0, the usual pace, to 1, a quiet evening: fish drift more than they
   * swim. They still come for food, only without a rush.
   */
  setCalm(calm: number) {
    this.calm = calm;
  }

  /** Where the middle of a fish may be at this distance from the camera. */
  getSwimArea(z: number, size = 1): SwimArea {
    const { width, height, depth } = this.options;
    const { horizontalPadding, verticalPadding } = this.getFishBounds(size);

    if (!this.visibleWater) {
      return {
        minX: -width / 2 + horizontalPadding,
        maxX: width / 2 - horizontalPadding,
        minY: -height / 2 + verticalPadding,
        maxY: height / 2 - verticalPadding,
      };
    }

    const { far, near } = this.visibleWater;
    const nearness = Math.max(0, Math.min(1, z / depth + 0.5));
    const at = (edge: keyof SwimArea) => far[edge] + (near[edge] - far[edge]) * nearness;

    // On a narrow phone the near water can be tighter than the fish.
    const inside = (min: number, max: number) =>
      min <= max ? [min, max] : [(min + max) / 2, (min + max) / 2];
    const [minX, maxX] = inside(at('minX') + horizontalPadding, at('maxX') - horizontalPadding);
    const [minY, maxY] = inside(at('minY') + verticalPadding, at('maxY') - verticalPadding);

    return { minX, maxX, minY, maxY };
  }

  addFish(fish: Fish) {
    this.fish.set(fish.id, fish);
  }

  createFish(id: string, size = 1, species: FishSpecies = 'basic'): Fish {
    // The same on every screen, so its tail beats alike too.
    const speed = 0.7 + seededRandom(hashString(id) + 97) * 0.7;

    const position = this.createRandomPosition(size);

    const target = this.createRandomTarget(undefined, undefined, size);

    const direction = this.directionTo(position, target);

    const initialSpeed = speed * 0.65;

    const fish: Fish = {
      id,
      size,
      position,
      target,

      velocity: {
        x: direction.x * initialSpeed,

        y: direction.y * initialSpeed,

        z: direction.z * initialSpeed,
      },

      speed,

      direction: direction.x >= 0 ? 'right' : 'left',

      behavior: 'wandering',
    };

    this.addFish(fish);
    this.species.set(id, species);
    this.madeAt.set(id, this.elapsedTime);

    return fish;
  }

  removeFish(id: string) {
    this.fish.delete(id);
    this.species.delete(id);

    this.personalities.delete(id);

    this.activities.delete(id);

    this.foodSeekProgress.delete(id);
    this.eatingUntil.delete(id);
    this.reactingUntil.delete(id);
    this.greeted.delete(id);
    this.characters.delete(id);
    this.nextIdeaAt.delete(id);
    this.chased.delete(id);
    this.comingBack.delete(id);
    this.stays.delete(id);
    this.nextStayAt.delete(id);
    this.lastStays.delete(id);
    this.puffedUntil.delete(id);
    this.led.delete(id);
    this.madeAt.delete(id);
  }

  /** Whether another screen moves the animals now. */
  isFollowing(): boolean {
    return this.elapsedTime < this.followingUntil;
  }

  /** Where everything is, for screens that follow this one. */
  describeMovement(pace = 1): AquariumMovement {
    const fish = [...this.fish.values()].map((one): AquariumMovement['fish'][number] => {
      const { id, position, velocity, size } = one;
      const byScreen = this.stays.has(id) || one.behavior === 'seeking-food';
      const { middle, half } = this.getWidth(position.z, byScreen ? undefined : size);
      const flags =
        (one.direction === 'right' ? MOVEMENT_FLAGS.facesRight : 0) |
        (this.isSettled(id) ? MOVEMENT_FLAGS.settled : 0) |
        (this.isPuffed(id) ? MOVEMENT_FLAGS.puffed : 0) |
        (this.getNibbleProgress(id) > 0 ? MOVEMENT_FLAGS.nibbling : 0) |
        (byScreen ? MOVEMENT_FLAGS.byScreen : 0);
      return [
        movementKey(id),
        rounded(half > 0 ? (position.x - middle) / half : 0),
        rounded(position.y),
        rounded(position.z),
        rounded(velocity.x),
        rounded(velocity.y),
        rounded(velocity.z),
        flags,
      ];
    });
    const food = [...this.food.values()].map(
      ({ id, position }): AquariumMovement['food'][number] => [
        id,
        rounded(position.x / this.getWidth(position.z).half),
        rounded(position.y),
        rounded(position.z),
      ],
    );
    return { halfWidth: rounded(this.getWidth(0).half), pace: rounded(pace), fish, food };
  }

  /**
   * Moves the animals the way another screen does. They glide to where they should
   * be, or are put there at once when nobody has been watching.
   */
  followMovement(movement: AquariumMovement, atOnce = false) {
    this.followingUntil = this.elapsedTime + FOLLOWING_SECONDS;
    const told = new Map(movement.fish.map((one) => [one[0], one]));
    const { pace } = movement;
    const narrower = this.getWidth(0).half / (movement.halfWidth || 1);

    for (const fish of this.fish.values()) {
      const one = told.get(movementKey(fish.id));
      // One that only this screen has so far swims by itself.
      if (!one) continue;
      const [, share, y, z, velocityX, velocityY, velocityZ, flags] = one;
      const has = (flag: number) => (flags & flag) !== 0;
      const byScreen = has(MOVEMENT_FLAGS.byScreen);
      const { middle, half } = this.getWidth(z, byScreen ? undefined : fish.size);
      const before = this.led.get(fish.id);
      const led: Led = {
        position: { x: middle + share * half, y, z },
        velocity: { x: velocityX, y: velocityY, z: velocityZ },
        step: { x: velocityX * narrower * pace, y: velocityY * pace, z: velocityZ * pace },
        direction: has(MOVEMENT_FLAGS.facesRight) ? 'right' : 'left',
        settled: has(MOVEMENT_FLAGS.settled),
        puffed: has(MOVEMENT_FLAGS.puffed),
        nibbling: has(MOVEMENT_FLAGS.nibbling),
        at: this.elapsedTime,
      };
      if (!before) this.returnToWandering(fish);
      if (led.nibbling && !before?.nibbling) {
        const { chewing } = this.getCharacterTraits(fish.id);
        this.eatingUntil.set(fish.id, this.elapsedTime + chewing);
      }
      this.led.set(fish.id, led);

      const age = this.elapsedTime - (this.madeAt.get(fish.id) ?? -Infinity);
      if (atOnce || (!before && age < JUST_MADE_SECONDS)) {
        fish.position = { ...led.position };
        fish.velocity = { ...led.velocity };
      }
    }

    const eaten = new Set(this.food.keys());
    for (const [id, share, y, z] of movement.food) {
      eaten.delete(id);
      const position = { x: share * this.getWidth(z).half, y, z };
      const food = this.food.get(id);
      if (food) food.position = position;
      else this.food.set(id, { id, position, sinkSpeed: DEFAULT_SINK_SPEED });
    }
    for (const id of eaten) this.food.delete(id);
  }

  /** This screen moves the animals from here on, starting where they are. */
  stopFollowing() {
    this.followingUntil = -Infinity;
    for (const id of [...this.led.keys()]) this.swimAlone(id);
  }

  private swimAlone(id: string) {
    const led = this.led.get(id);
    const fish = this.fish.get(id);
    this.led.delete(id);
    if (!led || !fish) return;
    this.returnToWandering(fish);
    if (led.puffed) this.puffedUntil.set(id, this.elapsedTime + 2);
  }

  /** Returns false when the animal swims by itself. */
  private moveAsTold(fish: Fish, deltaTime: number): boolean {
    const led = this.led.get(fish.id);
    if (!led) return false;
    const age = this.elapsedTime - led.at;
    if (age > FOLLOWING_SECONDS) {
      this.swimAlone(fish.id);
      return false;
    }

    // Between two messages it goes on the way it went.
    const { position, velocity } = fish;
    const guess = Math.min(age, LONGEST_GUESS_SECONDS);
    const isGuessing = age < LONGEST_GUESS_SECONDS ? deltaTime : 0;
    const missing = {
      x: led.position.x + led.step.x * guess - position.x,
      y: led.position.y + led.step.y * guess - position.y,
      z: led.position.z + led.step.z * guess - position.z,
    };
    const distance = Math.hypot(missing.x, missing.y, missing.z);
    const share = Math.min(
      1 - Math.exp(-CATCH_UP_RATE * deltaTime),
      (CATCH_UP_SPEED * deltaTime) / (distance || 1),
    );
    position.x += led.step.x * isGuessing + missing.x * share;
    position.y += led.step.y * isGuessing + missing.y * share;
    position.z += led.step.z * isGuessing + missing.z * share;

    // What is seen of its movement is that of the other screen: the heading, the
    // tail and the tilt. On a narrow phone it only covers less water with it.
    const ease = 1 - Math.exp(-9 * deltaTime);
    velocity.x += (led.velocity.x - velocity.x) * ease;
    velocity.y += (led.velocity.y - velocity.y) * ease;
    velocity.z += (led.velocity.z - velocity.z) * ease;
    fish.direction = led.direction;
    return true;
  }

  /** Where a fish of this size can swim from side to side, or the whole screen. */
  private getWidth(z: number, size?: number): { middle: number; half: number } {
    if (size !== undefined) {
      const { minX, maxX } = this.getSwimArea(z, size);
      return { middle: (minX + maxX) / 2, half: (maxX - minX) / 2 };
    }
    if (!this.visibleWater) return { middle: 0, half: this.options.width / 2 };
    const { far, near } = this.visibleWater;
    const nearness = Math.max(0, Math.min(1, z / this.options.depth + 0.5));
    return { middle: 0, half: far.maxX + (near.maxX - far.maxX) * nearness };
  }

  /** A fish that has grown keeps swimming where it is. */
  setFishSize(id: string, size: number) {
    const fish = this.fish.get(id);
    if (fish) fish.size = size;
  }

  /**
   * A touch makes a shy fish dart away and a brave one swim up to the glass. A
   * playful fish does both. It depends on the fish alone, so the phone and the
   * TV show the same answer. An octopus that would dart away hides instead.
   */
  touchFish(id: string) {
    const fish = this.fish.get(id);
    // The screen that moves it hears of the touch and answers for all.
    if (!fish || this.led.has(id)) return;

    fish.targetFoodId = undefined;
    this.foodSeekProgress.delete(id);
    this.greeted.delete(id);

    this.comingBack.delete(id);
    this.stays.delete(id);
    if (this.getTraits(id).puffs) this.puffedUntil.set(id, this.elapsedTime + PUFFED_SECONDS);

    const character = this.getCharacter(id);
    if (character === 'shy' || character === 'playful') {
      this.startle(fish);
      if (character === 'playful' && fish.behavior === 'startled') this.comingBack.add(id);
    } else {
      this.greet(fish);
    }
  }

  private startle(fish: Fish) {
    if (this.getTraits(fish.id).stays?.hides && this.hide(fish)) return;
    fish.behavior = 'startled';
    fish.targetFoodId = undefined;
    fish.target = this.createEscapeTarget(fish);
    this.reactingUntil.set(fish.id, this.elapsedTime + STARTLED_SECONDS);
  }

  private greet(fish: Fish) {
    fish.behavior = 'greeting';
    fish.target = this.createGreetingTarget(fish);
    this.reactingUntil.set(fish.id, this.elapsedTime + LONGEST_GREETING_SECONDS);
  }

  /** Whether it has blown itself up. */
  isPuffed(id: string): boolean {
    const led = this.led.get(id);
    if (led) return led.puffed;
    return this.elapsedTime < (this.puffedUntil.get(id) ?? 0);
  }

  /** A pufferfish makes itself round when a shark comes close, but not every time. */
  private watchForBigOnes(fish: Fish) {
    if (!this.getTraits(fish.id).puffs) return;
    const last = this.puffedUntil.get(fish.id) ?? -Infinity;
    if (this.elapsedTime < last + PUFF_AGAIN_SECONDS) return;
    for (const other of this.fish.values()) {
      if (!this.getTraits(other.id).isBig) continue;
      if (this.distance(fish.position, other.position) > SHARK_NEAR * other.size) continue;
      this.puffedUntil.set(fish.id, this.elapsedTime + PUFFED_SECONDS);
      return;
    }
  }

  /** Now and then an octopus hides and a stingray lies down. */
  private thinkOfStaying(fish: Fish) {
    const { stays } = this.getTraits(fish.id);
    if (!stays) return;

    const nextAt = this.nextStayAt.get(fish.id);
    if (nextAt === undefined) {
      const [least, spread] = stays.first;
      this.nextStayAt.set(fish.id, this.elapsedTime + least + Math.random() * spread);
      return;
    }
    if (fish.behavior !== 'wandering') return;

    const lastAt = this.lastStays.get(fish.id)?.at ?? -Infinity;
    if (stays.hides && this.elapsedTime - lastAt > HIDE_AGAIN_SECONDS) {
      for (const other of this.fish.values()) {
        if (!this.getTraits(other.id).isBig) continue;
        if (this.distance(fish.position, other.position) > SHARK_NEAR * other.size) continue;
        if (this.hide(fish)) return;
      }
    }
    if (this.elapsedTime < nextAt) return;
    if (stays.hides && this.hide(fish)) return;
    if (this.rest(fish)) return;
    // Nowhere to go now. Look again in a while.
    this.nextStayAt.set(fish.id, this.elapsedTime + 5);
  }

  private hide(fish: Fish): boolean {
    const place = this.pickPlace(fish, this.restingPlaces.hiding, ({ hidden }) => hidden);
    if (!place) return false;
    this.stay(fish, 'hiding', place.hidden, planHiding(place, this.getLift(fish)), place);
    return true;
  }

  private rest(fish: Fish): boolean {
    const place = this.pickPlace(fish, this.restingPlaces.sand, (sand) => sand);
    if (!place) return false;
    this.stay(fish, 'resting', place, planRest(place, this.getLift(fish)));
    return true;
  }

  private stay(
    fish: Fish,
    behavior: 'hiding' | 'resting',
    place: Vector3,
    steps: StayStep[],
    behind?: HidingPlace,
  ) {
    this.returnToWandering(fish);
    fish.behavior = behavior;
    fish.target = { ...steps[0].at };
    this.lastStays.set(fish.id, { place, at: this.elapsedTime });
    const [least, spread] = this.getTraits(fish.id).stays!.between;
    this.nextStayAt.set(fish.id, this.elapsedTime + least + Math.random() * spread);
    this.stays.set(fish.id, {
      steps,
      step: 0,
      place,
      since: this.elapsedTime,
      arrivedAt: null,
      looks: behind && (behind.peek.x < behind.hidden.x ? 'left' : 'right'),
    });
  }

  private getLift(fish: Fish): number {
    return (this.getTraits(fish.id).stays?.lift ?? 0) * fish.size;
  }

  /** The nearest free place, and another one than last time if there is any. */
  private pickPlace<Place>(
    fish: Fish,
    places: Place[],
    pointOf: (place: Place) => Vector3,
  ): Place | undefined {
    const last = this.lastStays.get(fish.id)?.place;
    let best: Place | undefined;
    let bestDistance = Infinity;
    for (const place of places) {
      const point = pointOf(place);
      const isTaken = [...this.stays].some(
        ([id, stay]) => id !== fish.id && this.distance(stay.place, point) < 2.2 * fish.size,
      );
      if (isTaken) continue;
      const isLast = last !== undefined && this.distance(last, point) < 1.5;
      const distance = this.distance(fish.position, point) + (isLast ? 100 : 0);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = place;
      }
    }
    return best;
  }

  /** Goes to the next leg of a stay when the time has come. */
  private continueStay(fish: Fish, stay: Stay) {
    const { at, seconds } = stay.steps[stay.step];
    if (stay.arrivedAt === null) {
      // Points on the way are only passed by.
      const near = seconds > 0 ? ARRIVED_DISTANCE : 0.6;
      if (this.distance(fish.position, at) < near) stay.arrivedAt = this.elapsedTime;
      else if (this.elapsedTime - stay.since > LONGEST_LEG_SECONDS * (1 + this.calm))
        this.returnToWandering(fish);
      return;
    }
    if (this.elapsedTime - stay.arrivedAt < seconds * (1 + this.calm)) return;

    stay.step += 1;
    stay.since = this.elapsedTime;
    stay.arrivedAt = null;
    if (stay.step === stay.steps.length) this.returnToWandering(fish);
    else fish.target = { ...stay.steps[stay.step].at };
  }

  /** Small fish that wander steer aside for a big one. From 0 to 1. */
  private makeWay(fish: Fish, direction: Vector3): { direction: Vector3; hurry: number } {
    const { isBig, keepsCourse } = this.getTraits(fish.id);
    if (isBig || keepsCourse || fish.behavior !== 'wandering') return { direction, hurry: 0 };

    let { x, y, z } = direction;
    let hurry = 0;
    for (const other of this.fish.values()) {
      if (!this.getTraits(other.id).isBig) continue;
      const aside = wayAside(fish, other);
      x += aside.x * 3.2;
      y += aside.y * 3.2;
      z += aside.z * 3.2;
      hurry = Math.max(hurry, Math.hypot(aside.x, aside.y, aside.z));
    }
    if (hurry === 0) return { direction, hurry };
    const length = Math.hypot(x, y, z) || 1;
    return { direction: { x: x / length, y: y / length, z: z / length }, hurry };
  }

  private getCharacter(id: string): FishCharacter {
    let character = this.characters.get(id);
    if (!character) {
      character = fishCharacter(id);
      this.characters.set(id, character);
    }
    return character;
  }

  private getCharacterTraits(id: string): CharacterTraits {
    return CHARACTER_TRAITS[this.getCharacter(id)];
  }

  /** Curious fish come to look, and playful ones start a chase. */
  private haveIdeas(fish: Fish) {
    const character = this.getCharacter(fish.id);
    if (character !== 'curious' && character !== 'playful') return;

    const pause = character === 'curious' ? VISIT_PAUSE : CHASE_PAUSE;
    const nextAt = this.nextIdeaAt.get(fish.id);
    if (nextAt === undefined) {
      // The first one comes sooner, so people who just look in see it too.
      this.nextIdeaAt.set(fish.id, this.elapsedTime + 6 + Math.random() * pause[0]);
      return;
    }
    if (this.elapsedTime < nextAt || fish.behavior !== 'wandering') return;

    this.nextIdeaAt.set(fish.id, this.elapsedTime + pause[0] + Math.random() * pause[1]);
    if (this.calm > TOO_CALM_TO_PLAY) return;

    // A shark after a small fish would look like a hunt, so it comes to the glass.
    if (character === 'curious' || this.getTraits(fish.id).isBig) {
      this.greet(fish);
      return;
    }

    let friend: Fish | undefined;
    let nearest = Infinity;
    for (const other of this.fish.values()) {
      if (other.id === fish.id || other.behavior !== 'wandering') continue;
      if (this.getTraits(other.id).isBig) continue;
      const distance = this.distance(fish.position, other.position);
      if (distance < nearest) {
        nearest = distance;
        friend = other;
      }
    }
    if (!friend) return;

    fish.behavior = 'chasing';
    this.chased.set(fish.id, friend.id);
    this.reactingUntil.set(fish.id, this.elapsedTime + LONGEST_CHASE_SECONDS);
  }

  /** Follows the other fish until it is caught. Then that one gets away fast. */
  private chase(fish: Fish) {
    const friend = this.fish.get(this.chased.get(fish.id) ?? '');
    const givesUp = this.elapsedTime >= (this.reactingUntil.get(fish.id) ?? 0);
    if (!friend || givesUp) {
      this.returnToWandering(fish);
      return;
    }
    fish.target = { ...friend.position };
    if (this.distance(fish.position, friend.position) > CAUGHT_DISTANCE) return;

    this.returnToWandering(fish);
    // One that eats or greets somebody is left alone.
    if (friend.behavior === 'wandering' && !this.led.has(friend.id)) this.startle(friend);
  }

  getFish(): Fish[] {
    return [...this.fish.values()];
  }

  getNibbleProgress(fishId: string): number {
    const remaining = (this.eatingUntil.get(fishId) ?? 0) - this.elapsedTime;

    if (remaining <= 0) {
      return 0;
    }

    // Nibbling occurs during the first 0.45 seconds after eating.
    const elapsed = this.getCharacterTraits(fishId).chewing - remaining;

    if (elapsed >= 0.45) {
      return 0;
    }

    return Math.sin((elapsed / 0.45) * Math.PI);
  }

  addFood(
    food: Omit<Food, 'sinkSpeed'> & {
      sinkSpeed?: number;
    },
  ) {
    const safePosition = this.getSafeFoodPosition(food.position);

    if (this.food.size >= MAX_FOOD) {
      const [oldest] = this.food.keys();
      this.food.delete(oldest);
    }

    this.food.set(food.id, {
      ...food,

      position: safePosition,

      sinkSpeed: food.sinkSpeed ?? DEFAULT_SINK_SPEED,
    });
  }

  getFood(): Food[] {
    return [...this.food.values()];
  }

  update(deltaTime: number) {
    const safeDeltaTime = Math.min(deltaTime, 0.05);

    this.elapsedTime += safeDeltaTime;

    this.updateFood(safeDeltaTime);

    this.assignFoodTargets();

    for (const fish of this.fish.values()) {
      if (!this.moveAsTold(fish, safeDeltaTime)) this.updateFish(fish, safeDeltaTime);
    }
  }

  private updateFood(deltaTime: number) {
    for (const food of this.food.values()) {
      food.position.y = Math.max(
        this.getFoodBounds(food.position.z).minY,

        food.position.y - food.sinkSpeed * deltaTime,
      );
    }
  }

  private assignFoodTargets() {
    const claimedFood = new Set<string>();

    /*
     * Preserve existing assignments.
     */
    for (const fish of this.fish.values()) {
      if (!fish.targetFoodId) {
        continue;
      }

      const food = this.food.get(fish.targetFoodId);

      if (!food || claimedFood.has(food.id)) {
        this.returnToWandering(fish);

        continue;
      }

      claimedFood.add(food.id);

      fish.behavior = 'seeking-food';

      fish.target = {
        ...food.position,
      };
    }

    if (this.food.size === 0) return;

    /*
     * Assign nearest available food. Snack lovers choose first and shy fish last.
     */
    const byAppetite = [...this.fish.values()].sort(
      (a, b) => this.getCharacterTraits(b.id).appetite - this.getCharacterTraits(a.id).appetite,
    );
    for (const fish of byAppetite) {
      if (this.led.has(fish.id)) continue;
      if (this.elapsedTime < (this.eatingUntil.get(fish.id) ?? 0)) {
        continue;
      }
      if (fish.targetFoodId || this.isReacting(fish)) {
        continue;
      }

      let closestFood: Food | undefined;

      let closestDistance = Infinity;

      for (const food of this.food.values()) {
        if (claimedFood.has(food.id)) {
          continue;
        }

        const distance = this.distance(fish.position, food.position);

        if (distance < closestDistance) {
          closestDistance = distance;

          closestFood = food;
        }
      }

      if (!closestFood) {
        continue;
      }

      claimedFood.add(closestFood.id);
      this.stays.delete(fish.id);

      fish.behavior = 'seeking-food';

      fish.targetFoodId = closestFood.id;

      fish.target = {
        ...closestFood.position,
      };
    }
  }

  private applyBoundaryAvoidance(fish: Fish, desiredDirection: Vector3): Vector3 {
    const halfDepth = this.options.depth / 2;

    const { horizontalPadding, verticalPadding, depthPadding } = this.getFishBounds(fish.size);

    const area = this.getSwimArea(fish.position.z, fish.size);

    const marginX = horizontalPadding * 1.2;

    const marginY = verticalPadding * 1.2;

    const marginZ = Math.max(0.9, depthPadding);

    let x = desiredDirection.x;
    let y = desiredDirection.y;
    let z = desiredDirection.z;

    /*
     * Start gently steering inward before
     * actually reaching the glass.
     */
    const rightDistance = area.maxX + horizontalPadding - fish.position.x;

    const leftDistance = fish.position.x - area.minX + horizontalPadding;

    if (rightDistance < marginX) {
      x -= (1 - rightDistance / marginX) * 2.0;
    }

    if (leftDistance < marginX) {
      x += (1 - leftDistance / marginX) * 2.0;
    }

    const topDistance = area.maxY + verticalPadding - fish.position.y;

    const bottomDistance = fish.position.y - area.minY + verticalPadding;

    if (topDistance < marginY) {
      y -= (1 - topDistance / marginY) * 1.9;
    }

    if (bottomDistance < marginY) {
      y += (1 - bottomDistance / marginY) * 1.9;
    }

    const frontDistance = halfDepth - fish.position.z;

    const backDistance = fish.position.z + halfDepth;

    if (frontDistance < marginZ) {
      z -= (1 - frontDistance / marginZ) * 1.3;
    }

    if (backDistance < marginZ) {
      z += (1 - backDistance / marginZ) * 1.3;
    }

    const length = Math.sqrt(x * x + y * y + z * z) || 1;

    return {
      x: x / length,
      y: y / length,
      z: z / length,
    };
  }

  private applyFishSeparation(fish: Fish, desiredDirection: Vector3): Vector3 {
    let separationX = 0;
    let separationY = 0;
    let separationZ = 0;
    let nearbyFish = 0;
    const { isBig } = this.getTraits(fish.id);

    for (const other of this.fish.values()) {
      if (other.id === fish.id) {
        continue;
      }
      // Small fish make way for a big one, so it swims straight on.
      if (isBig && !this.getTraits(other.id).isBig && other.behavior === 'wandering') continue;

      const dx = fish.position.x - other.position.x;

      const dy = fish.position.y - other.position.y;

      const dz = fish.position.z - other.position.z;

      const distanceSquared = dx * dx + dy * dy + dz * dz;

      if (distanceSquared <= 0.0001) {
        const direction = fish.id < other.id ? -1 : 1;

        separationX += direction;
        nearbyFish += 1;
        continue;
      }

      const distance = Math.sqrt(distanceSquared);

      const separationDistance = 0.72 * (fish.size + other.size);

      if (distance >= separationDistance) {
        continue;
      }

      const strength = 1 - distance / separationDistance;

      separationX += (dx / distance) * strength;

      separationY += (dy / distance) * strength * 0.7;

      separationZ += (dz / distance) * strength;

      nearbyFish += 1;
    }

    if (nearbyFish === 0) {
      return desiredDirection;
    }

    const separationWeight = fish.behavior === 'seeking-food' ? 1.15 : 1.45;

    const x = desiredDirection.x + separationX * separationWeight;

    const y = desiredDirection.y + separationY * separationWeight;

    const z = desiredDirection.z + separationZ * separationWeight;

    const length = Math.sqrt(x * x + y * y + z * z) || 1;

    return {
      x: x / length,
      y: y / length,
      z: z / length,
    };
  }

  private getFishBounds(size = 1) {
    const safeSize = Math.max(0.6, Math.min(1.4, size));

    return {
      horizontalPadding:
        (this.visibleWater ? VISIBLE_PADDING.horizontal : FISH_BOUNDS.horizontalPadding) * safeSize,

      verticalPadding:
        (this.visibleWater ? VISIBLE_PADDING.vertical : FISH_BOUNDS.verticalPadding) * safeSize,

      depthPadding: FISH_BOUNDS.depthPadding * safeSize,
    };
  }

  private updateFish(fish: Fish, deltaTime: number) {
    const personality = this.getPersonality(fish);

    this.haveIdeas(fish);
    this.thinkOfStaying(fish);
    this.watchForBigOnes(fish);

    if (fish.behavior === 'chasing') this.chase(fish);

    const isIdling = this.updateActivity(fish);

    if (fish.behavior === 'seeking-food' && fish.targetFoodId) {
      const food = this.food.get(fish.targetFoodId);

      if (!food) {
        this.returnToWandering(fish);
      } else {
        fish.target = {
          ...food.position,
        };

        const foodDistance = this.distance(fish.position, food.position);

        if (foodDistance < 0.4) {
          this.eatFood(fish, food);

          return;
        }

        if (this.isFoodTargetStalled(fish, food, foodDistance)) {
          this.returnToWandering(fish);
        }
      }
    }

    if (this.isReacting(fish) && this.elapsedTime >= (this.reactingUntil.get(fish.id) ?? 0)) {
      const comesBack = this.comingBack.has(fish.id);
      this.returnToWandering(fish);
      if (comesBack) this.greet(fish);
    }

    const stayingAt = this.stays.get(fish.id);
    if (stayingAt) this.continueStay(fish, stayingAt);
    const stay = this.stays.get(fish.id);

    let distanceToTarget = this.distance(fish.position, fish.target);

    /*
     * Pick a new wandering target before
     * completely stopping.
     */
    if (fish.behavior === 'wandering' && distanceToTarget < 0.75) {
      fish.target = this.createWanderingTarget(fish, personality);

      distanceToTarget = this.distance(fish.position, fish.target);
    }

    const targetDirection = this.directionTo(fish.position, fish.target);

    const { direction: desiredDirection, hurry } = stay
      ? { direction: targetDirection, hurry: 0 }
      : this.makeWay(
          fish,
          this.applyFishSeparation(fish, this.applyBoundaryAvoidance(fish, targetDirection)),
        );

    /*
     * Small continuous speed variation keeps
     * cruising from looking mechanical.
     */
    const cruisingVariation = 0.68 + Math.sin(fish.position.x * 0.7 + fish.position.y * 0.4) * 0.08;

    /*
     * Personality affects both normal
     * cruising speed and how strongly the
     * fish reacts to food.
     */
    let targetSpeed =
      fish.behavior === 'seeking-food'
        ? fish.speed * personality.foodExcitement
        : fish.speed * cruisingVariation * personality.cruiseSpeed;

    /*
     * Wandering fish occasionally enter a
     * short idle/glide period. Food seeking
     * always keeps its normal speed.
     */
    if (fish.behavior === 'wandering' && isIdling) {
      targetSpeed *= 0.18;
    } else if (fish.behavior === 'wandering') {
      targetSpeed *= this.getSwimPulse(fish.id);
    }
    // Aside without a rush, also out of a pause.
    if (hurry > 0) targetSpeed = Math.max(targetSpeed, fish.speed * (0.5 + hurry * 1.1));

    targetSpeed *= 1 - this.calm * (fish.behavior === 'seeking-food' ? 0.3 : 0.5);

    /*
     * Slow down when approaching food.
     */
    if (fish.behavior === 'seeking-food' && distanceToTarget < 1.2) {
      const approachFactor = Math.max(0.55, distanceToTarget / 1.2);

      targetSpeed *= approachFactor;
    }

    if (fish.behavior === 'chasing') {
      targetSpeed = fish.speed * 2.4 * this.getTraits(fish.id).dash;
    } else if (fish.behavior === 'startled') {
      targetSpeed = fish.speed * 3.6 * this.getTraits(fish.id).dash;
    } else if (fish.behavior === 'greeting') {
      targetSpeed = fish.speed * 2.2 * this.getTraits(fish.id).dash;

      if (distanceToTarget < 1) {
        // Arrived: hover at the glass for a moment.
        targetSpeed *= 0.08;
        if (!this.greeted.has(fish.id)) {
          this.greeted.add(fish.id);
          this.reactingUntil.set(fish.id, this.elapsedTime + GREETING_SECONDS);
        }
      }
    }

    if (stay) {
      const { seconds, brisk } = stay.steps[stay.step];
      targetSpeed = fish.speed * (brisk ? 1.15 : 0.6) * (1 - this.calm * 0.4);
      // Settle softly where it stays, and pass by the points on the way.
      if (seconds > 0) targetSpeed *= Math.min(1, distanceToTarget / 0.7);
    }

    // A ball is a poor swimmer.
    if (this.isPuffed(fish.id)) targetSpeed *= 0.4;

    const desiredVelocity: Vector3 = {
      x: desiredDirection.x * targetSpeed,

      y: desiredDirection.y * targetSpeed,

      z: desiredDirection.z * targetSpeed,
    };

    /*
     * Responsive fish make tighter turns.
     * Calm fish make broader, slower turns.
     */
    const currentSpeed = Math.hypot(fish.velocity.x, fish.velocity.y, fish.velocity.z);

    const isSlowingDown = fish.behavior === 'wandering' && isIdling && currentSpeed > targetSpeed;

    const steering =
      (fish.behavior === 'startled'
        ? 9
        : fish.behavior === 'seeking-food' ||
            fish.behavior === 'greeting' ||
            fish.behavior === 'chasing' ||
            hurry > 0
          ? 2.8
          : stay
            ? 4
            : isSlowingDown
              ? 0.65
              : 1.45) * personality.turnResponsiveness;

    const steeringAmount = 1 - Math.exp(-steering * deltaTime);

    fish.velocity.x += (desiredVelocity.x - fish.velocity.x) * steeringAmount;

    fish.velocity.y += (desiredVelocity.y - fish.velocity.y) * steeringAmount;

    fish.velocity.z += (desiredVelocity.z - fish.velocity.z) * steeringAmount;

    const lastY = fish.position.y;
    fish.position.x += fish.velocity.x * deltaTime;

    fish.position.y += fish.velocity.y * deltaTime;

    fish.position.z += fish.velocity.z * deltaTime;

    // The floor and the space behind a decoration are lower than fish swim.
    if (!stay) this.keepFishInsideAquarium(fish, lastY + RISE_SPEED * deltaTime);

    if (stay?.looks && stay.step > 0) {
      fish.direction = stay.looks;
    } else if (Math.abs(fish.velocity.x) > 0.08) {
      fish.direction = fish.velocity.x >= 0 ? 'right' : 'left';
    }
  }

  private keepFishInsideAquarium(fish: Fish, highestFloor: number) {
    const { depthPadding } = this.getFishBounds(fish.size);

    const area = this.getSwimArea(fish.position.z, fish.size);
    const { minX, maxX, maxY } = area;
    // One that leaves the sand rises to where fish swim, and does not jump there.
    const minY = Math.min(area.minY, highestFloor);

    const minZ = -this.options.depth / 2 + depthPadding;

    const maxZ = this.options.depth / 2 - depthPadding;

    if (fish.position.x < minX) {
      fish.position.x = minX;

      fish.velocity.x = Math.abs(fish.velocity.x);
    }

    if (fish.position.x > maxX) {
      fish.position.x = maxX;

      fish.velocity.x = -Math.abs(fish.velocity.x);
    }

    if (fish.position.y < minY) {
      fish.position.y = minY;

      fish.velocity.y = Math.abs(fish.velocity.y);
    }

    if (fish.position.y > maxY) {
      fish.position.y = maxY;

      fish.velocity.y = -Math.abs(fish.velocity.y);
    }

    if (fish.position.z < minZ) {
      fish.position.z = minZ;

      fish.velocity.z = Math.abs(fish.velocity.z);
    }

    if (fish.position.z > maxZ) {
      fish.position.z = maxZ;

      fish.velocity.z = -Math.abs(fish.velocity.z);
    }
  }

  private eatFood(fish: Fish, food: Food) {
    this.food.delete(food.id);

    this.returnToWandering(fish);

    // Brief pause after eating before chasing another pellet.
    this.eatingUntil.set(fish.id, this.elapsedTime + this.getCharacterTraits(fish.id).chewing);
  }

  private returnToWandering(fish: Fish) {
    fish.behavior = 'wandering';

    fish.targetFoodId = undefined;

    this.foodSeekProgress.delete(fish.id);
    this.reactingUntil.delete(fish.id);
    this.greeted.delete(fish.id);
    this.chased.delete(fish.id);
    this.comingBack.delete(fish.id);
    this.stays.delete(fish.id);

    const personality = this.getPersonality(fish);

    fish.target = this.createWanderingTarget(fish, personality);
  }

  private isReacting(fish: Fish): boolean {
    return fish.behavior === 'startled' || fish.behavior === 'greeting';
  }

  /** Away to the side with more room, and deeper into the tank. */
  private createEscapeTarget(fish: Fish): Vector3 {
    const { depthPadding } = this.getFishBounds(fish.size);
    const z = Math.max(-this.options.depth / 2 + depthPadding, fish.position.z - 3);
    const { minX, maxX, minY, maxY } = this.getSwimArea(z, fish.size);
    const goRight = maxX - fish.position.x > fish.position.x - minX;

    return {
      x: goRight ? maxX : minX,
      y: Math.max(minY, Math.min(maxY, fish.position.y + (Math.random() - 0.5) * 2)),
      z,
    };
  }

  /** Close to the front glass, near the middle, where everybody sees the fish. */
  private createGreetingTarget(fish: Fish): Vector3 {
    const z = this.options.depth / 2 - 1.5;
    const { minX, maxX, minY, maxY } = this.getSwimArea(z, fish.size);
    const middleY = (minY + maxY) / 2;

    return {
      x: Math.max(minX, Math.min(maxX, fish.position.x * 0.5)),
      y: middleY + Math.max(-1, Math.min(1, fish.position.y - middleY)),
      z,
    };
  }

  private getFoodBounds(z: number) {
    const minZ = -this.options.depth / 2 + 0.65;
    const maxZ = this.options.depth / 2 - 0.65;

    if (this.visibleWater) {
      // Pellets rest where even a big fish can reach them.
      return { ...this.getSwimArea(z, 1.15), minZ, maxZ };
    }

    return {
      minX: -this.options.width / 2 + 1.15,

      maxX: this.options.width / 2 - 1.15,

      minY: -this.options.height / 2 + 1.45,

      maxY: this.options.height / 2 - 0.55,

      minZ,

      maxZ,
    };
  }

  private getSafeFoodPosition(position: Vector3): Vector3 {
    const bounds = this.getFoodBounds(position.z);

    return {
      x: Math.max(bounds.minX, Math.min(bounds.maxX, position.x)),

      y: Math.max(bounds.minY, Math.min(bounds.maxY, position.y)),

      z: Math.max(bounds.minZ, Math.min(bounds.maxZ, position.z)),
    };
  }

  private isFoodTargetStalled(fish: Fish, food: Food, distance: number): boolean {
    const existing = this.foodSeekProgress.get(fish.id);

    if (!existing || existing.foodId !== food.id) {
      this.foodSeekProgress.set(fish.id, {
        foodId: food.id,
        bestDistance: distance,
        lastProgressAt: this.elapsedTime,
      });

      return false;
    }

    /*
     * Only count meaningful progress so tiny
     * steering oscillations do not keep an
     * unreachable target alive forever.
     */
    if (distance < existing.bestDistance - 0.12) {
      existing.bestDistance = distance;

      existing.lastProgressAt = this.elapsedTime;

      return false;
    }

    const stalledFor = this.elapsedTime - existing.lastProgressAt;

    if (stalledFor < 4.5) {
      return false;
    }

    /*
     * Remove the unreachable pellet as well.
     * Otherwise another fish would immediately
     * claim the same bad target.
     */
    this.food.delete(food.id);

    this.foodSeekProgress.delete(fish.id);

    return true;
  }

  private createRandomPosition(size = 1): Vector3 {
    const { depthPadding } = this.getFishBounds(size);

    const minZ = -this.options.depth / 2 + depthPadding;

    const maxZ = this.options.depth / 2 - depthPadding;

    const z = minZ + Math.random() * (maxZ - minZ);

    const { minX, maxX, minY, maxY } = this.getSwimArea(z, size);

    return {
      x: minX + Math.random() * (maxX - minX),

      y: minY + Math.random() * (maxY - minY),

      z,
    };
  }

  private createWanderingTarget(fish: Fish, personality: FishPersonality): Vector3 {
    const target = this.createRandomTarget(fish.position, personality, fish.size);
    const { low = 0 } = this.getTraits(fish.id);
    if (low > 0) {
      const { minY } = this.getSwimArea(target.z, fish.size);
      target.y += (minY - target.y) * low;
    }
    const { depth } = this.getCharacterTraits(fish.id);
    // Without company there is nobody to hide behind or to lead.
    if (depth === 0 || this.fish.size < 2) return target;

    // Halfway from anywhere to the favorite place, so it still moves about.
    const favorite = depth * this.options.depth * 0.36;
    const z = target.z + (favorite - target.z) * 0.5;
    const { minX, maxX, minY, maxY } = this.getSwimArea(z, fish.size);
    return {
      x: Math.max(minX, Math.min(maxX, target.x)),
      y: Math.max(minY, Math.min(maxY, target.y)),
      z,
    };
  }

  private createRandomTarget(from?: Vector3, personality?: FishPersonality, size = 1): Vector3 {
    const { depthPadding } = this.getFishBounds(size);

    const minZ = -this.options.depth / 2 + depthPadding;

    const maxZ = this.options.depth / 2 - depthPadding;

    if (!from) {
      return this.createRandomPosition(size);
    }

    /*
     * Fish mainly cruise horizontally.
     */
    const horizontalDistance = 2.5 + Math.random() * 3.5;

    const horizontalDirection = Math.random() < 0.5 ? -1 : 1;

    const verticalRange = personality?.verticalRange ?? 1;

    const depthRange = personality?.depthRange ?? 1;

    /*
     * Give wandering fish meaningful front/back
     * travel, so they move between foreground and
     * background instead of hovering in one plane.
     */
    const z = Math.max(minZ, Math.min(maxZ, from.z + (Math.random() - 0.5) * 4.8 * depthRange));

    const { minX, maxX, minY, maxY } = this.getSwimArea(z, size);

    return {
      x: Math.max(minX, Math.min(maxX, from.x + horizontalDistance * horizontalDirection)),

      y: Math.max(minY, Math.min(maxY, from.y + (Math.random() - 0.5) * 2.2 * verticalRange)),

      z,
    };
  }

  /**
   * Real fish do not cruise evenly: a few strong tail beats, then a glide.
   * Averages about 1, and every fish has its own rhythm.
   */
  private getSwimPulse(fishId: string): number {
    let seed = 0;
    for (let index = 0; index < fishId.length; index++) {
      seed = (seed * 31 + fishId.charCodeAt(index)) % 997;
    }
    const period = 2.6 + (seed % 7) * 0.3;
    const progress = (this.elapsedTime / period + seed / 997) % 1;
    const kick = 0.35;

    return progress < kick ? 1.75 : 0.3 + 0.6 * ((1 - progress) / (1 - kick));
  }

  private updateActivity(fish: Fish): boolean {
    const { pause } = this.getTraits(fish.id);
    const { pauseEvery, pauseLength } = this.getCharacterTraits(fish.id);

    let activity = this.activities.get(fish.id);

    if (!activity) {
      activity = {
        idleUntil: 0,

        nextIdleAt: this.elapsedTime + (pause.first + Math.random() * 10) * pauseEvery,
      };

      this.activities.set(fish.id, activity);
    }

    /*
     * Food and touches always win over idling.
     */
    if (fish.behavior !== 'wandering') {
      return false;
    }

    if (this.elapsedTime < activity.idleUntil) {
      return true;
    }

    if (this.elapsedTime >= activity.nextIdleAt) {
      const idleDuration = (pause.length[0] + Math.random() * pause.length[1]) * pauseLength;

      activity.idleUntil = this.elapsedTime + idleDuration * (1 + this.calm);

      activity.nextIdleAt = activity.idleUntil + (pause.between + Math.random() * 10) * pauseEvery;

      return true;
    }

    return false;
  }

  private getTraits(fishId: string): SpeciesTraits {
    return SPECIES_TRAITS[this.species.get(fishId) ?? 'basic'];
  }

  private getPersonality(fish: Fish): FishPersonality {
    const existing = this.personalities.get(fish.id);

    if (existing) {
      return existing;
    }

    /*
     * Generate deterministic pseudo-random
     * traits from the fish ID.
     *
     * The same fish therefore keeps the same
     * personality after a page refresh.
     */
    const seed = hashString(fish.id);

    const random = (offset: number) => seededRandom(seed + offset);

    const traits = this.getTraits(fish.id);
    const pick = ([least, spread]: Trait, offset: number) => least + random(offset) * spread;

    const character = this.getCharacterTraits(fish.id);

    const personality: FishPersonality = {
      cruiseSpeed: pick(traits.cruiseSpeed, 11) * character.cruiseSpeed,
      turnResponsiveness: pick(traits.turnResponsiveness, 23) * character.turnResponsiveness,
      verticalRange: pick(traits.verticalRange, 37),
      depthRange: pick(traits.depthRange, 51),
      foodExcitement: pick(traits.foodExcitement, 67) * character.foodExcitement,
    };

    this.personalities.set(fish.id, personality);

    return personality;
  }

  private distance(a: Vector3, b: Vector3) {
    const dx = a.x - b.x;

    const dy = a.y - b.y;

    const dz = a.z - b.z;

    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  private directionTo(from: Vector3, to: Vector3): Vector3 {
    const dx = to.x - from.x;

    const dy = to.y - from.y;

    const dz = to.z - from.z;

    const length = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;

    return {
      x: dx / length,
      y: dy / length,
      z: dz / length,
    };
  }
}
