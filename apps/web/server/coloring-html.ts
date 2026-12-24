import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FISH_TEMPLATES } from '../src/lib/image-processing/fishTemplateRegistry.ts';
import { escapeHtml, PREVIEW } from './shared-fish-page.ts';

const SITE = 'https://drawarium.app';

type Page = { path: string; title: string; description: string; picture: string };

const pages: Page[] = [
  {
    path: '/coloring-pages',
    title: 'Free printable fish and sea animal coloring pages | Drawarium',
    description: `${FISH_TEMPLATES.length} free coloring pages to print. Color one, scan it with your phone and watch it swim.`,
    picture: '/fish-templates/previews/all.jpg',
  },
  ...FISH_TEMPLATES.map(({ id, name, about }) => ({
    path: `/coloring-pages/${id}`,
    title: `${name} coloring page: free printable PDF | Drawarium`,
    description: `Print this free ${name.toLowerCase()} coloring page, color it, then scan it with your phone and watch it swim. ${about}`,
    picture: `/fish-templates/previews/${id}.jpg`,
  })),
];

function headFor({ path, title, description, picture }: Page): string {
  const [safeTitle, safeDescription] = [escapeHtml(title), escapeHtml(description)];
  return [
    `<title>${safeTitle}</title>`,
    `<meta name="description" content="${safeDescription}" />`,
    `<link rel="canonical" href="${SITE}${path}" />`,
    '<meta property="og:site_name" content="Drawarium" />',
    '<meta property="og:type" content="website" />',
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDescription}" />`,
    `<meta property="og:url" content="${SITE}${path}" />`,
    `<meta property="og:image" content="${SITE}${picture}" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta name="twitter:card" content="summary_large_image" />',
  ].join('\n    ');
}

/**
 * Gives every coloring page its own title and description in the built HTML,
 * and lists them in the sitemap. Search engines and messengers read these first.
 */
export async function writeColoringHtml(dist: string): Promise<void> {
  const html = await readFile(join(dist, 'index.html'), 'utf8');
  if (!PREVIEW.test(html)) throw new Error('index.html has no link preview block to replace.');
  await mkdir(join(dist, 'coloring-pages'), { recursive: true });
  await Promise.all(
    pages.map((page) =>
      writeFile(
        join(dist, `${page.path}.html`),
        html.replace(PREVIEW, () => headFor(page)),
      ),
    ),
  );
  const addresses = ['/', ...pages.map((page) => page.path)];
  await writeFile(
    join(dist, 'sitemap.xml'),
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...addresses.map((path) => `  <url><loc>${SITE}${path}</loc></url>`),
      '</urlset>',
      '',
    ].join('\n'),
  );
}
