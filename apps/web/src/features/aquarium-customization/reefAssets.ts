/**
 * Every object that can stand on the seabed, in a theme or placed by hand.
 * Saved aquariums use these names, so never rename them.
 * The API accepts the same list: see reefAssetSchema in packages/aquarium-engine.
 */
export const REEF_ASSET_IDS = [
  'rocks',
  'seaweed',
  'coral',
  'brain-coral',
  'tube-sponge',
  'sea-fan',
  'anemone',
  'plate-coral',
  'finger-coral',
  'starfish',
  'ruin-column',
  'ruin-arch',
  'reef-fan',
  'reef-arch',
  'living-reef',
  'coral-tower',
  'shipwreck',
  'treasure-chest',
  'broad-plant',
  'stem-plant',
  'moss-carpet',
  'driftwood',
  'kelp',
  'seagrass',
  'glow-plant',
  'glow-mushroom',
  'forest-kelp',
  'frosty-rocks',
  'anchor-ice',
  'sea-urchin',
  'crab',
  'submarine',
  'diver',
  'anchor',
  'step-temple',
  'temple',
  'statue',
  'starlight-coral',
  'starlight-fingers',
  'castle',
  'castle-tower',
] as const;

export type ReefAssetId = (typeof REEF_ASSET_IDS)[number];

export function isReefAssetId(value: unknown): value is ReefAssetId {
  return (REEF_ASSET_IDS as readonly unknown[]).includes(value);
}
