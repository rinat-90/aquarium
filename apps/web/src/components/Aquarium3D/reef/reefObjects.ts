import * as THREE from 'three';
import {
  buildAnemone,
  buildBrainCoral,
  buildFingerCoral,
  buildMushroomCoral,
  buildPlateCoral,
  buildSeaFan,
  buildStaghornCoral,
  buildStarfish,
  buildTubeSponge,
} from './corals';
import type { ReefAssetId } from '../../../features/aquarium-customization/reefAssets';
import { MeshBuilder } from './meshBuilder';
import { buildAnchor, buildDiver, buildStatue } from './figures';
import { buildStepTemple, buildTemple } from './masonry';
import { buildStarlightCoral, buildStarlightFingers } from './starlight';
import { buildCastle, buildCastleTower } from './castle';
import { buildSubmarine } from './submarine';
import { buildCrab, buildSeaUrchin } from './animals';
import { buildAnchorIce, buildFrostyRocks } from './ice';
import { reefMotionOf } from './movers';
import { buildForestKelp, buildKelp, buildSeagrass, buildSeaPen, buildSeaweed } from './plants';
import { createReefMaterial } from './reefMaterial';
import { buildBroadPlant, buildDriftwood, buildMossCarpet, buildStemPlant } from './freshwater';
import { buildCoralTower, buildLivingReef } from './livingReef';
import { buildShipwreck, buildTreasureChest } from './shipwreck';
import { buildReefArch, buildRocks, buildRuinArch, buildRuinColumn } from './stone';

type Builder = (mesh: MeshBuilder, color: THREE.Color, seed: number, detail: number) => void;

const BUILDERS: Record<ReefAssetId, Builder> = {
  rocks: buildRocks,
  seaweed: buildSeaweed,
  coral: buildStaghornCoral,
  'brain-coral': buildBrainCoral,
  'tube-sponge': buildTubeSponge,
  'sea-fan': buildSeaFan,
  anemone: buildAnemone,
  'plate-coral': buildPlateCoral,
  'finger-coral': buildFingerCoral,
  starfish: buildStarfish,
  'ruin-column': buildRuinColumn,
  'ruin-arch': buildRuinArch,
  'reef-fan': buildSeaFan,
  'reef-arch': buildReefArch,
  'living-reef': buildLivingReef,
  'coral-tower': buildCoralTower,
  shipwreck: buildShipwreck,
  'treasure-chest': buildTreasureChest,
  'broad-plant': buildBroadPlant,
  'stem-plant': buildStemPlant,
  'moss-carpet': buildMossCarpet,
  driftwood: buildDriftwood,
  kelp: buildKelp,
  seagrass: buildSeagrass,
  'glow-plant': buildSeaPen,
  'glow-mushroom': buildMushroomCoral,
  'forest-kelp': buildForestKelp,
  'frosty-rocks': buildFrostyRocks,
  'anchor-ice': buildAnchorIce,
  'sea-urchin': buildSeaUrchin,
  crab: buildCrab,
  submarine: buildSubmarine,
  diver: buildDiver,
  anchor: buildAnchor,
  'step-temple': buildStepTemple,
  temple: buildTemple,
  statue: buildStatue,
  castle: buildCastle,
  'castle-tower': buildCastleTower,
  'starlight-coral': buildStarlightCoral,
  'starlight-fingers': buildStarlightFingers,
};

/** Leaves and plates without a back side of their own. */
const THIN = new Set<ReefAssetId>([
  'kelp',
  'seagrass',
  'seaweed',
  'plate-coral',
  'shipwreck',
  'treasure-chest',
  'broad-plant',
  'stem-plant',
  'moss-carpet',
  'forest-kelp',
  'anchor-ice',
  'castle',
  'castle-tower',
]);

export function hash(text: string): number {
  let value = 2166136261;
  for (let index = 0; index < text.length; index++) {
    value = Math.imul(value ^ text.charCodeAt(index), 16777619);
  }
  return value >>> 0;
}

/** The id makes every object grow a little differently, the same way each time. */
export function createReefGeometry(type: ReefAssetId, color: string, id: string, detail = 1) {
  const mesh = new MeshBuilder(detail);
  BUILDERS[type](mesh, new THREE.Color(color), hash(id) % 997, detail);
  return mesh.build();
}

export function createReefObject(type: ReefAssetId, color: string, id: string, detail = 1) {
  return new THREE.Mesh(
    createReefGeometry(type, color, id, detail),
    createReefMaterial({ thin: THIN.has(type), motion: reefMotionOf(type) }),
  );
}
