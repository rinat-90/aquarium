import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';

const API_TIMEOUT_MS = 3000;
export const PREVIEW = /<!-- link preview[^>]*-->[\s\S]*?<!-- \/link preview -->/;
const HOST = /^[a-z0-9.-]+(:\d+)?$/i;

/** The code in the address of a shared fish, or null for any other page. */
export function sharedFishCode(url: string): string | null {
  return /^\/f\/([A-Za-z0-9_-]{16})\/?(?:\?|$)/.exec(url)?.[1] ?? null;
}

export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

/** What messengers read. They do not run the app, so it has to be in the page itself. */
export function fishPreview(name: string, drawn: boolean, pageUrl: string, pictureUrl: string) {
  const title = escapeHtml(`Meet ${name}`);
  const description = drawn
    ? 'Somebody drew this fish, and now it swims. Draw your own.'
    : 'A fish made in Drawarium. Draw your own and watch it swim.';
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    '<meta name="robots" content="noindex" />',
    '<meta property="og:site_name" content="Drawarium" />',
    '<meta property="og:type" content="website" />',
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${escapeHtml(pageUrl)}" />`,
    `<meta property="og:image" content="${escapeHtml(pictureUrl)}" />`,
    '<meta property="og:image:type" content="image/jpeg" />',
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta name="twitter:card" content="summary_large_image" />',
  ].join('\n    ');
}

/** The address the visitor sees. Only used inside the page that this visitor gets. */
function originOf(req: IncomingMessage): string | null {
  const host = req.headers.host;
  if (!host || !HOST.test(host)) return null;
  return `${req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'}://${host}`;
}

/** Serves the app for a shared fish, with the name and picture of that fish in it. */
export function createSharedFishPage({ dist, apiTarget }: { dist: string; apiTarget: string }) {
  let page: Promise<string> | null = null;

  async function previewOf(code: string, req: IncomingMessage): Promise<string | null> {
    const origin = originOf(req);
    if (!origin) return null;
    try {
      // The API counts requests by the visitor's address, not by this server's.
      const headers: Record<string, string> = {};
      for (const name of ['x-client-ip', 'x-proxy-secret']) {
        const value = req.headers[name];
        if (typeof value === 'string') headers[name] = value;
      }
      const response = await fetch(new URL(`/api/shared/${code}`, apiTarget), {
        headers,
        signal: AbortSignal.timeout(API_TIMEOUT_MS),
      });
      if (!response.ok) return null;
      const fish = (await response.json()) as { name: string; species: string };
      return fishPreview(
        fish.name,
        fish.species === 'drawn',
        `${origin}/f/${code}`,
        `${origin}/api/shared/${code}/picture.jpg`,
      );
    } catch (error) {
      console.error('No preview for a shared fish:', error);
      return null;
    }
  }

  return async (code: string, req: IncomingMessage, res: ServerResponse) => {
    try {
      page ??= readFile(join(dist, 'index.html'), 'utf8');
      const [html, preview] = await Promise.all([page, previewOf(code, req)]);
      // The page itself works without the preview, and says so if the link has ended.
      const body = preview ? html.replace(PREVIEW, () => preview) : html;
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache',
        // Often a child's drawing: for people with the link, not for search engines.
        'X-Robots-Tag': 'noindex',
      });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch (error) {
      page = null;
      console.error('Could not serve a shared fish:', error);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  };
}
