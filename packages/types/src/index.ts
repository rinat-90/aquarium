export type Vector2 = {
  x: number;
  y: number;
};

export type Vector3 = {
  x: number;
  y: number;
  z: number;
};

export type FishDirection = 'left' | 'right';

/**
 * 'startled' and 'greeting' are short answers to a touch. A curious fish also
 * greets on its own, and 'chasing' is a playful fish after another one.
 */
export type FishBehavior = 'wandering' | 'seeking-food' | 'startled' | 'greeting' | 'chasing';

export type Fish = {
  id: string;
  size: number;

  position: Vector3;
  velocity: Vector3;
  target: Vector3;

  speed: number;
  direction: FishDirection;

  behavior: FishBehavior;
  targetFoodId?: string;
};

export type Food = {
  id: string;

  position: Vector3;

  sinkSpeed: number;
};
