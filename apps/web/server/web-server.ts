import { createServer, ServerResponse, type IncomingMessage } from 'node:http';
import { createProxyServer } from 'http-proxy-3';
import sirv from 'sirv';
import { createSharedFishPage, sharedFishCode } from './shared-fish-page.ts';

export type WebServerOptions = {
  /** Families and the owner of the site have a site each. The admin has nothing for visitors. */
  site: 'families' | 'admin';
  /** Folder with the production build. */
  dist: string;
  /** Where API requests go. */
  apiTarget: string;
  /** Shared with the API, so it believes the visitor address sent from here. */
  proxySecret?: string;
  /** An address the site has left. Pages opened there move to the new one. */
  moved?: MovedSite;
};

export type MovedSite = {
  /** Host name only, such as old.example.com. */
  fromHost: string;
  /** Without a slash at the end, such as https://example.com. */
  to: string;
};

/** Whether the API answers this request, rather than a page or file from the build. */
export function isApiRequest(url: string, accept = ''): boolean {
  if (/^\/(api|content|socket\.io)(?=[/?]|$)/.test(url)) return true;
  // These paths are also pages. A browser opening one asks for HTML.
  return /^\/(aquariums|fish)(?=[/?]|$)/.test(url) && !accept.includes('text/html');
}

/** Whether this asks for something that only the admin site passes on. */
export function isAdminRequest(url: string): boolean {
  let path = url.split('?')[0];
  try {
    path = decodeURIComponent(path);
  } catch {
    // The API refuses such an address too.
  }
  return /^\/+api\/+admin(?=\/|$)/i.test(path);
}

/** Only the admin's own pages may use its sign-in, not even pages of the families' site. */
const isFromElsewhere = (req: IncomingMessage) =>
  ['cross-site', 'same-site'].includes(String(req.headers['sec-fetch-site']));

const ADMIN_HEADERS = {
  'X-Robots-Tag': 'noindex',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
};

/** Where a page opened at the old address is now, or null to answer as usual. */
export function newAddressOf(req: IncomingMessage, moved: MovedSite): string | null {
  const url = req.url ?? '/';
  if (req.headers.host?.toLowerCase() !== moved.fromHost) return null;
  if ((req.method !== 'GET' && req.method !== 'HEAD') || !url.startsWith('/')) return null;
  // The iPhone app shows these inside itself and refuses to leave the address it knows.
  if (/^\/native(?=[-/?]|$)/.test(url)) return null;
  // Tabs and TVs that are still open keep loading their data and files here.
  // Email links open an API address as a page, so they move too.
  const accept = req.headers.accept ?? '';
  if (accept.includes('text/html')) return moved.to + url;
  const mode = req.headers['sec-fetch-mode'];
  if (mode && mode !== 'navigate') return null;
  // Messengers read shared fish without asking for HTML.
  return sharedFishCode(url) ? moved.to + url : null;
}

/** How long browsers may reuse a file from the build without asking again. */
export function cacheControlFor(path: string): string {
  // Built files carry a content hash in their name, so they never change.
  if (path.startsWith('/assets/')) return 'public, max-age=31536000, immutable';
  // Other pictures keep their name when they change.
  if (/\.(webp|png|jpg|svg)$/.test(path)) {
    return 'public, max-age=3600, stale-while-revalidate=604800';
  }
  return 'no-cache';
}

export function createWebServer({ site, dist, apiTarget, proxySecret, moved }: WebServerOptions) {
  const files = sirv(dist, {
    etag: true,
    // Every page is index.html. A missing file is a 404, never index.html.
    single: true,
    // The build leaves a compressed copy beside each file. See compress-build.ts.
    brotli: true,
    gzip: true,
    setHeaders: (res, path) => res.setHeader('Cache-Control', cacheControlFor(path)),
  });

  const proxy = createProxyServer({ target: apiTarget, changeOrigin: true });

  proxy.on('error', (error, _req, res) => {
    console.error('API request failed:', error.message);
    if (!res) return;
    if (!(res instanceof ServerResponse)) {
      res.destroy();
    } else if (res.headersSent) {
      res.destroy();
    } else {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'The aquarium server is not answering. Try again soon.' }));
    }
  });

  /** Tell the API who is asking. It would otherwise see only this server's address. */
  function addVisitorAddress(req: IncomingMessage) {
    // Never pass on what a visitor claims.
    delete req.headers['x-client-ip'];
    delete req.headers['x-proxy-secret'];
    if (!proxySecret) return;
    // Railway's edge sets X-Real-IP and overwrites any value from outside.
    const edgeAddress = req.headers['x-real-ip'];
    const address = typeof edgeAddress === 'string' ? edgeAddress : req.socket.remoteAddress;
    if (address) req.headers['x-client-ip'] = address;
    req.headers['x-proxy-secret'] = proxySecret;
  }

  const sharedFishPage = createSharedFishPage({ dist, apiTarget });

  function passOn(req: IncomingMessage, res: ServerResponse) {
    addVisitorAddress(req);
    proxy.web(req, res);
  }

  function sendFile(req: IncomingMessage, res: ServerResponse) {
    if (req.method === 'GET' || req.method === 'HEAD') files(req, res);
    else res.writeHead(405, { Allow: 'GET, HEAD' }).end();
  }

  function refuse(res: ServerResponse, status: number, error: string) {
    res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error }));
  }

  function answerAdmin(req: IncomingMessage, res: ServerResponse) {
    for (const [name, value] of Object.entries(ADMIN_HEADERS)) res.setHeader(name, value);
    if (!/^\/api(?=[/?]|$)/.test(req.url ?? '/')) sendFile(req, res);
    else if (isFromElsewhere(req)) refuse(res, 403, 'Not allowed');
    else passOn(req, res);
  }

  function answerFamilies(req: IncomingMessage, res: ServerResponse) {
    const url = req.url ?? '/';
    const newAddress = moved && newAddressOf(req, moved);
    if (newAddress) {
      // Not permanent: browsers would remember that even if the site had to move back.
      res.writeHead(302, { Location: newAddress, 'Cache-Control': 'no-store' }).end();
    } else if (isAdminRequest(url)) {
      refuse(res, 404, 'Not found');
    } else if (isApiRequest(url, req.headers.accept)) {
      passOn(req, res);
    } else {
      const code = req.method === 'GET' || req.method === 'HEAD' ? sharedFishCode(url) : null;
      if (!code) return sendFile(req, res);
      addVisitorAddress(req);
      void sharedFishPage(code, req, res);
    }
  }

  const server = createServer(site === 'admin' ? answerAdmin : answerFamilies);

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy());
    if (site === 'admin' || !/^\/socket\.io(?=[/?]|$)/.test(req.url ?? '')) {
      socket.destroy();
      return;
    }
    addVisitorAddress(req);
    proxy.ws(req, socket, head);
  });

  return server;
}
