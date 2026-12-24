/**
 * The coloring pages, in the order people see them. Every animal looks to the left.
 * The build also reads this list, for search engines (see server/coloring-html.ts).
 */
export const FISH_TEMPLATES = [
  {
    id: 'clownfish',
    name: 'Clownfish',
    about: 'Real clownfish are orange with three white stripes, and they live among sea anemones.',
  },
  {
    id: 'sea-turtle',
    name: 'Sea turtle',
    about: 'Real green sea turtles have a brown and olive shell and fly through the water.',
  },
  {
    id: 'seahorse',
    name: 'Seahorse',
    about: 'Real seahorses swim upright and hold on to sea grass with their tails.',
  },
  {
    id: 'jellyfish',
    name: 'Jellyfish',
    about: 'Real jellyfish have no bones, no brain and no heart, and some of them glow.',
  },
  {
    id: 'blue-tang',
    name: 'Blue tang',
    about: 'Real blue tangs are bright blue with a black pattern and a yellow tail.',
  },
  {
    id: 'angelfish',
    name: 'Angelfish',
    about: 'Real freshwater angelfish are tall and flat, often silver with dark stripes.',
  },
  {
    id: 'goldfish',
    name: 'Goldfish',
    about: 'Real goldfish can be orange, white, red or black, and they can live for many years.',
  },
  {
    id: 'betta',
    name: 'Betta',
    about: 'Real bettas come in red, blue, purple and white, with fins like long skirts.',
  },
  {
    id: 'guppy',
    name: 'Guppy',
    about: 'Real guppies are tiny, and no two tails have the same colors.',
  },
] as const;

export type FishTemplateId = (typeof FISH_TEMPLATES)[number]['id'];

/** The coloring page with this id, or null for anything else, such as a mistyped address. */
export function findFishTemplate(id: string | null | undefined) {
  return FISH_TEMPLATES.find((page) => page.id === id) ?? null;
}

export function getFishTemplateAssets(id: FishTemplateId) {
  return {
    /** The drawing itself, sharp at any size. */
    page: `/fish-templates/pages/${id}.svg`,
    reference: `/fish-templates/references/${id}.png`,
    mask: `/fish-templates/masks/${id}.png`,
    guide: `/fish-templates/guides/${id}.png`,
    /** Ready to print, with the code that opens the scanner. */
    pdf: `/fish-templates/print/${id}.pdf`,
  };
}
