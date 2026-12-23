import type { AquariumDecorationAssetId } from './types';

export type DecorationAssetDefinition = {
  id: AquariumDecorationAssetId;
  name: string;
  category: 'coral' | 'plants' | 'rocks';
  defaultColor: string;
  defaultScale: number;
  minScale: number;
  maxScale: number;
};

const DECORATIONS: DecorationAssetDefinition[] = [
  {
    id: 'living-reef',
    name: 'Coral Rock',
    category: 'coral',
    defaultColor: '#92867a',
    defaultScale: 1,
    minScale: 0.5,
    maxScale: 1.8,
  },
  {
    id: 'coral',
    name: 'Staghorn Coral',
    category: 'coral',
    defaultColor: '#e0a58c',
    defaultScale: 1,
    minScale: 0.5,
    maxScale: 1.8,
  },
  {
    id: 'brain-coral',
    name: 'Brain Coral',
    category: 'coral',
    defaultColor: '#9aa552',
    defaultScale: 0.9,
    minScale: 0.5,
    maxScale: 1.8,
  },
  {
    id: 'finger-coral',
    name: 'Finger Coral',
    category: 'coral',
    defaultColor: '#a678c8',
    defaultScale: 0.9,
    minScale: 0.5,
    maxScale: 1.8,
  },
  {
    id: 'plate-coral',
    name: 'Leaf Coral',
    category: 'coral',
    defaultColor: '#a3ab62',
    defaultScale: 0.9,
    minScale: 0.5,
    maxScale: 1.8,
  },
  {
    id: 'sea-fan',
    name: 'Sea Fan',
    category: 'coral',
    defaultColor: '#c0397a',
    defaultScale: 0.9,
    minScale: 0.5,
    maxScale: 1.8,
  },
  {
    id: 'anemone',
    name: 'Anemone',
    category: 'coral',
    defaultColor: '#e08aa8',
    defaultScale: 0.9,
    minScale: 0.5,
    maxScale: 1.8,
  },
  {
    id: 'tube-sponge',
    name: 'Tube Sponge',
    category: 'coral',
    defaultColor: '#d9792b',
    defaultScale: 0.9,
    minScale: 0.5,
    maxScale: 1.8,
  },
  {
    id: 'starfish',
    name: 'Starfish',
    category: 'coral',
    defaultColor: '#c8452b',
    defaultScale: 0.9,
    minScale: 0.5,
    maxScale: 1.8,
  },
  {
    id: 'glow-mushroom',
    name: 'Mushroom Coral',
    category: 'coral',
    defaultColor: '#c070ff',
    defaultScale: 0.9,
    minScale: 0.5,
    maxScale: 1.8,
  },
  {
    id: 'seaweed',
    name: 'Wavy Seaweed',
    category: 'plants',
    defaultColor: '#3f9a55',
    defaultScale: 0.85,
    minScale: 0.5,
    maxScale: 1.6,
  },
  {
    id: 'kelp',
    name: 'Giant Kelp',
    category: 'plants',
    defaultColor: '#7f9a38',
    defaultScale: 1,
    minScale: 0.5,
    maxScale: 1.8,
  },
  {
    id: 'seagrass',
    name: 'Seagrass',
    category: 'plants',
    defaultColor: '#5aa352',
    defaultScale: 1,
    minScale: 0.5,
    maxScale: 1.8,
  },
  {
    id: 'glow-plant',
    name: 'Glowing Sea Pen',
    category: 'plants',
    defaultColor: '#4fe0d0',
    defaultScale: 1,
    minScale: 0.5,
    maxScale: 1.8,
  },
  {
    id: 'rocks',
    name: 'Ocean Rocks',
    category: 'rocks',
    defaultColor: '#8f887c',
    defaultScale: 0.9,
    minScale: 0.5,
    maxScale: 1.8,
  },
  {
    id: 'reef-arch',
    name: 'Rock Arch',
    category: 'rocks',
    defaultColor: '#8d8474',
    defaultScale: 1,
    minScale: 0.5,
    maxScale: 1.8,
  },
  {
    id: 'ruin-column',
    name: 'Broken Column',
    category: 'rocks',
    defaultColor: '#a39a80',
    defaultScale: 0.9,
    minScale: 0.5,
    maxScale: 1.6,
  },
  {
    id: 'ruin-arch',
    name: 'Ancient Arch',
    category: 'rocks',
    defaultColor: '#a39a80',
    defaultScale: 0.8,
    minScale: 0.5,
    maxScale: 1.4,
  },
  {
    id: 'reef-fan',
    name: 'Reef Fan',
    category: 'coral',
    defaultColor: '#ff729e',
    defaultScale: 0.9,
    minScale: 0.5,
    maxScale: 1.8,
  },
];

export const DECORATION_REGISTRY = Object.fromEntries(
  DECORATIONS.map((decoration) => [decoration.id, decoration]),
) as Record<AquariumDecorationAssetId, DecorationAssetDefinition>;

/** What people can pick. The reef fan is the same as the sea fan, kept for older themes. */
export const DECORATION_CATALOG = DECORATIONS.filter(({ id }) => id !== 'reef-fan');

export const DECORATION_CATEGORIES = [
  { id: 'coral', label: '🪸 Corals' },
  { id: 'plants', label: '🌿 Plants' },
  { id: 'rocks', label: '🪨 Rocks & ruins' },
] as const;

/** A small picture of the real 3D object, made by the same code that draws it. */
export function decorationPicture(id: AquariumDecorationAssetId): string {
  return `/decorations/${id === 'reef-fan' ? 'sea-fan' : id}.webp`;
}
