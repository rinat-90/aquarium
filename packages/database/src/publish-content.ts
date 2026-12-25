import { prisma } from './index.js';
import type { Prisma } from './generated/prisma/client.js';
import { themeDefinitionSchema } from '@aquarium/aquarium-engine/content';
import { THEME_SCENERY } from '@aquarium/aquarium-engine/theme-scenery';

const args = process.argv.slice(2).filter((arg) => arg !== '--');
const apply = args.includes('--apply');
const themes = [
  {
    id: 'sunny-reef',
    name: 'Sunny Reef',
    emoji: '☀️',
    appearance: {
      background: 'coral',
      substrate: 'white-sand',
      lighting: 'sunny',
      bubbles: 'lots',
    },
  },
  {
    id: 'ocean-garden',
    name: 'Ocean Garden',
    emoji: '🌿',
    appearance: { background: 'ocean', substrate: 'sand', lighting: 'soft', bubbles: 'some' },
  },
  {
    id: 'midnight-sea',
    name: 'Midnight Sea',
    emoji: '🌙',
    appearance: {
      background: 'deep-sea',
      substrate: 'dark-gravel',
      lighting: 'night',
      bubbles: 'some',
    },
  },
  {
    id: 'magic-lagoon',
    name: 'Magic Lagoon',
    emoji: '✨',
    appearance: { background: 'fantasy', substrate: 'pebbles', lighting: 'soft', bubbles: 'lots' },
  },
  {
    id: 'coral-garden',
    name: 'Coral Garden',
    emoji: '🪸',
    appearance: {
      background: 'coral',
      substrate: 'white-sand',
      lighting: 'sunny',
      bubbles: 'some',
    },
  },
  {
    id: 'anemone-reef',
    name: 'Anemone Reef',
    emoji: '🌸',
    appearance: { background: 'ocean', substrate: 'sand', lighting: 'sunny', bubbles: 'some' },
  },
  {
    id: 'sunken-ruins',
    name: 'Sunken Ruins',
    emoji: '🏛️',
    appearance: { background: 'coral', substrate: 'sand', lighting: 'soft', bubbles: 'some' },
  },
  {
    id: 'sunken-ship',
    name: 'Sunken Ship',
    emoji: '⚓',
    appearance: { background: 'ocean', substrate: 'sand', lighting: 'sunny', bubbles: 'some' },
  },
  {
    id: 'planted-garden',
    name: 'Planted Garden',
    emoji: '🌱',
    appearance: {
      background: 'freshwater',
      substrate: 'pebbles',
      lighting: 'sunny',
      bubbles: 'some',
    },
  },
  {
    id: 'coral-canyon',
    name: 'Coral Canyon',
    emoji: '🌈',
    appearance: {
      background: 'coral',
      substrate: 'white-sand',
      lighting: 'sunny',
      bubbles: 'lots',
    },
  },
  {
    id: 'kelp-forest',
    name: 'Kelp Forest',
    emoji: '🦀',
    appearance: {
      background: 'kelp-forest',
      substrate: 'sand',
      lighting: 'sunny',
      bubbles: 'some',
    },
  },
  {
    id: 'winter-sea',
    name: 'Winter Sea',
    emoji: '❄️',
    appearance: {
      background: 'icy',
      substrate: 'white-sand',
      lighting: 'soft',
      bubbles: 'some',
    },
  },
  {
    id: 'sunken-city',
    name: 'Sunken City',
    emoji: '🏺',
    appearance: { background: 'ocean', substrate: 'sand', lighting: 'sunny', bubbles: 'some' },
  },
  {
    id: 'glowing-reef',
    name: 'Glowing Reef',
    emoji: '🌟',
    appearance: {
      background: 'deep-sea',
      substrate: 'dark-gravel',
      lighting: 'soft',
      bubbles: 'some',
    },
  },
  {
    id: 'reef-cave',
    name: 'Reef Cave',
    emoji: '🪨',
    appearance: { background: 'cave', substrate: 'sand', lighting: 'sunny', bubbles: 'some' },
  },
  {
    id: 'sunken-castle',
    name: 'Sunken Castle',
    emoji: '🏰',
    appearance: {
      background: 'kelp-forest',
      substrate: 'sand',
      lighting: 'sunny',
      bubbles: 'some',
    },
  },
  {
    id: 'whale-bay',
    name: 'Whale Bay',
    emoji: '🐋',
    appearance: { background: 'ocean', substrate: 'sand', lighting: 'sunny', bubbles: 'some' },
  },
  {
    id: 'dolphin-lagoon',
    name: 'Dolphin Lagoon',
    emoji: '🐬',
    appearance: {
      background: 'coral',
      substrate: 'white-sand',
      lighting: 'sunny',
      bubbles: 'some',
    },
  },
  {
    id: 'twilight-deep',
    name: 'Twilight Deep',
    emoji: '🪼',
    appearance: {
      background: 'deep-sea',
      substrate: 'dark-gravel',
      lighting: 'soft',
      bubbles: 'some',
    },
  },
] as const;

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

async function main() {
  const unsupportedArgs = args.filter((arg) => arg !== '--apply');
  if (unsupportedArgs.length > 0) {
    throw new Error(
      `Unsupported arguments: ${unsupportedArgs.join(', ')}. Only --apply is supported.`,
    );
  }
  console.log(
    apply ? 'APPLY MODE: publishing theme definitions' : 'DRY RUN: no changes will be written',
  );
  const target = process.env.DATABASE_URL;
  if (target) {
    try {
      const u = new URL(target);
      console.log(`Database target: ${u.hostname}:${u.port || '5432'}/${u.pathname.slice(1)}`);
    } catch {
      console.log('Database target: DATABASE_URL set (could not parse hostname)');
    }
  } else console.log('Database target: resolved by existing database configuration');

  for (const theme of themes) {
    const definition = themeDefinitionSchema.parse({
      schemaVersion: 2,
      ...theme,
      scenery: THEME_SCENERY[theme.id],
    });
    const payload = { type: 'THEME', data: definition };
    const existing = await prisma.contentItem.findUnique({
      where: { type_slug: { type: 'THEME', slug: theme.id } },
      include: { versions: true },
    });
    const published = existing?.versions.find((v) => v.id === existing.publishedVersionId);
    if (published && canonical(published.definition) === canonical(payload)) {
      console.log(`${theme.id}: unchanged (v${published.version})`);
      continue;
    }
    const next = Math.max(0, ...(existing?.versions.map((v) => v.version) ?? [])) + 1;
    console.log(
      `${theme.id}: ${existing ? `publish v${next}` : 'create and publish v1'}${published ? ` (current v${published.version})` : ''}`,
    );
    if (!apply) continue;

    await prisma.$transaction(async (tx) => {
      const item = await tx.contentItem.upsert({
        where: { type_slug: { type: 'THEME', slug: theme.id } },
        create: { type: 'THEME', slug: theme.id, name: theme.name },
        update: {},
      });
      const versions = await tx.contentVersion.findMany({ where: { contentItemId: item.id } });
      const active = versions.find((v) => v.id === item.publishedVersionId);
      if (active && canonical(active.definition) === canonical(payload)) return;
      const nextVersion = Math.max(0, ...versions.map((v) => v.version)) + 1;
      const version = await tx.contentVersion.create({
        data: {
          contentItemId: item.id,
          version: nextVersion,
          schemaVersion: 2,
          definition: payload as Prisma.InputJsonValue,
        },
      });
      await tx.contentItem.update({
        where: { id: item.id },
        data: {
          name: theme.name,
          status: 'PUBLISHED',
          publishedVersionId: version.id,
        },
      });
    });
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
