import { AQUARIUM_THEMES } from '../aquarium-customization/themeRegistry';
import type { AquariumBackground, AquariumCustomization } from '../aquarium-customization/types';

/** What the water of an aquarium sounds like. The app makes the sound from this. */
export type WaterSound = {
  /** The deep hum, as the highest frequency it keeps. Lower sounds deeper. */
  humHz: number;
  /** How loud the hum is next to the bubbles, from 0 to 1. */
  hum: number;
  /** Small bubbles in a second. Many together sound like a trickle. */
  bubbles: number;
  /** Pitch of a middle-sized bubble. */
  bubbleHz: number;
  /** Groups of large, slow bubbles in a minute. */
  gurgles: number;
};

/** The light of evening mode. Colors multiply what is there by day, so darker means dimmer. */
export type EveningLight = {
  /** Under the surface, where the last light comes in. */
  high: string;
  /** At the bottom and in the corners. */
  low: string;
  /** Light on the waves and the rays below them. */
  surface: string;
  /** How much brighter glowing plants and corals get. 1 leaves them as they are. */
  glow: number;
};

/** A theme can bring its own. What it leaves out comes from its water. */
export type ThemeAmbience = {
  sound?: Partial<WaterSound>;
  evening?: Partial<EveningLight>;
};

const WATER: Record<AquariumBackground, { sound: WaterSound; evening: EveningLight }> = {
  ocean: {
    sound: { humHz: 320, hum: 0.7, bubbles: 9, bubbleHz: 900, gurgles: 4 },
    evening: { high: '#c09c98', low: '#4d4658', surface: '#ffae78', glow: 2.2 },
  },
  coral: {
    sound: { humHz: 420, hum: 0.55, bubbles: 14, bubbleHz: 1100, gurgles: 5 },
    evening: { high: '#b98d86', low: '#4a4358', surface: '#ffa672', glow: 2.2 },
  },
  'deep-sea': {
    sound: { humHz: 200, hum: 0.9, bubbles: 4, bubbleHz: 650, gurgles: 3 },
    evening: { high: '#a9a3b8', low: '#565478', surface: '#9fb4ff', glow: 1.8 },
  },
  fantasy: {
    sound: { humHz: 300, hum: 0.5, bubbles: 12, bubbleHz: 1300, gurgles: 4 },
    evening: { high: '#b8918f', low: '#4d4060', surface: '#ff9fc0', glow: 2.6 },
  },
  freshwater: {
    // A small stream runs into the tank.
    sound: { humHz: 520, hum: 0.4, bubbles: 26, bubbleHz: 1250, gurgles: 2 },
    evening: { high: '#bb9468', low: '#4c4842', surface: '#ffc27a', glow: 2 },
  },
  'kelp-forest': {
    // Leaves rub against each other and air slips off them.
    sound: { humHz: 380, hum: 0.6, bubbles: 12, bubbleHz: 950, gurgles: 6 },
    evening: { high: '#c39a6a', low: '#4a4a48', surface: '#ffb866', glow: 2 },
  },
  cave: {
    // Rock all around: a deep hum, and single drops of air that ring.
    sound: { humHz: 230, hum: 0.85, bubbles: 5, bubbleHz: 1000, gurgles: 5 },
    evening: { high: '#c0988a', low: '#54506a', surface: '#ffae78', glow: 2.4 },
  },
  icy: {
    // The ice shuts out the wind and the waves.
    sound: { humHz: 210, hum: 0.8, bubbles: 4, bubbleHz: 1400, gurgles: 2 },
    evening: { high: '#c4a3b4', low: '#565a80', surface: '#ffb9a8', glow: 1.8 },
  },
};

function resolve(appearance: AquariumCustomization) {
  const theme = AQUARIUM_THEMES.find(({ id }) => id === appearance.themeId);
  return { water: WATER[appearance.background], ambience: theme?.ambience };
}

export function getWaterSound(appearance: AquariumCustomization): WaterSound {
  const { water, ambience } = resolve(appearance);
  return { ...water.sound, ...ambience?.sound };
}

export function getEveningLight(appearance: AquariumCustomization): EveningLight {
  const { water, ambience } = resolve(appearance);
  return { ...water.evening, ...ambience?.evening };
}
