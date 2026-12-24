// @vitest-environment node
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compressBuild } from '../../server/compress-build';
import { createWebServer, isApiRequest } from '../../server/web-server';

const CODE = 'abcd_efgh-ijkl12';

let dist: string;
let api: Server;
let web: Server;
let seen: { url?: string; headers: IncomingHttpHeaders };
const base = (server: Server) => `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const listen = (server: Server) => once(server.listen(0, '127.0.0.1'), 'listening');
const html = { accept: 'text/html,*/*' };

beforeAll(async () => {
  dist = mkdtempSync(join(tmpdir(), 'web-'));
  mkdirSync(join(dist, 'assets'));
  writeFileSync(
    join(dist, 'index.html'),
    '<head><!-- link preview --><title>Drawarium</title><!-- /link preview --></head>Drawarium',
  );
  writeFileSync(join(dist, 'assets/app-abc.js'), 'app()');
  writeFileSync(join(dist, 'sw.js'), 'worker()');
  writeFileSync(join(dist, 'assets/big-abc.js'), 'app();'.repeat(1000));
  mkdirSync(join(dist, 'coloring-pages'));
  writeFileSync(join(dist, 'coloring-pages/betta.html'), 'Betta page');
  await compressBuild(dist);
  api = createServer((req, res) => {
    seen = { url: req.url, headers: req.headers };
    if (req.url === `/api/shared/${CODE}`) {
      res.end(JSON.stringify({ name: '"><script>Bob $&', species: 'drawn' }));
      return;
    }
    if (req.url?.startsWith('/api/shared/')) res.statusCode = 404;
    res.end('from api');
  });
  api.on('upgrade', (req, socket) => {
    seen = { url: req.url, headers: req.headers };
    socket.end(
      'HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n',
    );
  });
  await listen(api);
  web = createWebServer({ site: 'families', dist, apiTarget: base(api), proxySecret: 'secret' });
  await listen(web);
});

afterAll(() => {
  web.close();
  api.close();
  rmSync(dist, { recursive: true });
});

describe('production web server', () => {
  it('serves the app for pages and the API for data on the same path', async () => {
    for (const path of ['/', '/aquariums/abc', '/fish/create', '/tv/pair/abc_-1']) {
      const response = await fetch(base(web) + path, { headers: html });
      expect(await response.text()).toContain('Drawarium');
      expect(response.headers.get('cache-control')).toBe('no-cache');
    }
    for (const path of ['/aquariums', '/fish/1/texture', '/content?type=THEME', '/api/x']) {
      expect(await (await fetch(base(web) + path)).text()).toBe('from api');
      expect(seen.url).toBe(path);
    }
    // Email links open an API address in the browser.
    expect(isApiRequest('/api/auth/verify-email?token=1', 'text/html')).toBe(true);
    expect(isApiRequest('/fish-templates/guppy.png')).toBe(false);
  });

  it('serves the built page of a coloring page, and the app for its scanner', async () => {
    const page = await fetch(`${base(web)}/coloring-pages/betta`, { headers: html });
    expect(await page.text()).toBe('Betta page');
    const scan = await fetch(`${base(web)}/coloring-pages/betta/scan`, { headers: html });
    expect(await scan.text()).toContain('Drawarium');
  });

  it('lets browsers keep built files and answers 404 for missing ones', async () => {
    const built = await fetch(`${base(web)}/assets/app-abc.js`);
    expect(built.headers.get('cache-control')).toContain('immutable');
    expect(built.headers.get('content-type')).toContain('javascript');
    const worker = await fetch(`${base(web)}/sw.js`);
    expect(worker.headers.get('cache-control')).toBe('no-cache');
    const missing = await fetch(`${base(web)}/assets/gone.js`);
    expect(missing.status).toBe(404);
    expect(missing.headers.get('cache-control')).toBeNull();
  });

  it('sends compressed files to browsers that accept them', async () => {
    const url = `${base(web)}/assets/big-abc.js`;
    for (const encoding of ['br', 'gzip']) {
      const response = await fetch(url, { headers: { 'accept-encoding': encoding } });
      expect(response.headers.get('content-encoding')).toBe(encoding);
      expect(response.headers.get('content-type')).toContain('javascript');
      expect(response.headers.get('cache-control')).toContain('immutable');
      expect(response.headers.get('vary')).toContain('Accept-Encoding');
      expect(Number(response.headers.get('content-length'))).toBeLessThan(500);
      expect(await response.text()).toHaveLength(6000);
    }
    const plain = await fetch(url, { headers: { 'accept-encoding': 'identity' } });
    expect(plain.headers.get('content-encoding')).toBeNull();
    expect(await plain.text()).toHaveLength(6000);
  });

  it('tells the API the address from the edge, not the one a visitor claims', async () => {
    await fetch(`${base(web)}/api/x`, {
      headers: { 'x-real-ip': '203.0.113.7', 'x-client-ip': '1.1.1.1', 'x-proxy-secret': 'guess' },
    });
    expect(seen.headers['x-client-ip']).toBe('203.0.113.7');
    expect(seen.headers['x-proxy-secret']).toBe('secret');
  });

  it('puts the name and picture of a shared fish into its page', async () => {
    const response = await fetch(`${base(web)}/f/${CODE}?from=chat`, {
      headers: { 'x-forwarded-proto': 'https', 'x-real-ip': '203.0.113.7' },
    });
    const page = await response.text();
    const host = new URL(base(web)).host;
    expect(page).toContain(
      `<meta property="og:image" content="https://${host}/api/shared/${CODE}/picture.jpg" />`,
    );
    expect(page).toContain('<title>Meet &#34;&#62;&#60;script&#62;Bob $&#38;</title>');
    expect(page).not.toContain('<script>');
    expect(page).not.toContain('<title>Drawarium</title>');
    expect(response.headers.get('x-robots-tag')).toBe('noindex');
    expect(seen.headers['x-client-ip']).toBe('203.0.113.7');
  });

  it('still opens the app when a shared fish is gone or the API is down', async () => {
    const gone = await fetch(`${base(web)}/f/abcdefghijklmnop`);
    expect(gone.status).toBe(200);
    expect(await gone.text()).toContain('<title>Drawarium</title>');

    const alone = createWebServer({ site: 'families', dist, apiTarget: 'http://127.0.0.1:1' });
    await listen(alone);
    const response = await fetch(`${base(alone)}/f/${CODE}`);
    expect(await response.text()).toContain('<title>Drawarium</title>');
    alone.close();
  });

  it('forwards live connections', async () => {
    const upgrade = request(`${base(web)}/socket.io/?transport=websocket`, {
      headers: { connection: 'Upgrade', upgrade: 'websocket', 'x-real-ip': '203.0.113.7' },
    }).end();
    const [response, socket] = await once(upgrade, 'upgrade');
    socket.destroy();
    expect(response.statusCode).toBe(101);
    expect(seen.headers['x-client-ip']).toBe('203.0.113.7');
  });

  it('answers with an error while the API is down', async () => {
    const alone = createWebServer({ site: 'families', dist, apiTarget: 'http://127.0.0.1:1' });
    await listen(alone);
    const response = await fetch(`${base(alone)}/api/x`);
    expect(response.status).toBe(502);
    expect((await response.json()).error).toContain('not answering');
    alone.close();
  });

  describe('at the old address', () => {
    const moved = { fromHost: 'old.example.com', to: 'https://new.example.com' };
    let old: Server;

    /** fetch() does not let a test choose the Host header. */
    async function open(path: string, headers: Record<string, string> = html, method = 'GET') {
      const sent = request(base(old) + path, {
        method,
        headers: { host: 'old.example.com', ...headers },
      }).end();
      const [response] = await once(sent, 'response');
      response.resume();
      return { status: response.statusCode, location: response.headers.location };
    }

    beforeAll(async () => {
      old = createWebServer({ site: 'families', dist, apiTarget: base(api), moved });
      await listen(old);
    });
    afterAll(() => old.close());

    it('sends every page to the same page at the new address', async () => {
      for (const path of [
        '/',
        '/tv',
        '/tv/pair/abc_-1',
        '/aquariums/abc?tab=fish',
        '/reset-password?token=a%2Fb',
        '/api/auth/verify-email?token=1&callbackURL=%2Faquariums',
        '//evil.example',
      ]) {
        expect(await open(path)).toEqual({ status: 302, location: moved.to + path });
      }
      expect((await open('/', { ...html, host: 'OLD.example.com' }, 'HEAD')).status).toBe(302);
      // A messenger that makes a preview of a shared fish.
      expect((await open(`/f/${CODE}`, { accept: '*/*' })).status).toBe(302);
    });

    it('keeps working for tabs, TVs and the iPhone app that are still open', async () => {
      const any = { accept: '*/*' };
      for (const path of ['/api/x', '/aquariums', '/fish/1/texture', '/assets/app-abc.js', '/']) {
        expect(await open(path, any)).toEqual({ status: 200, location: undefined });
      }
      expect((await open('/api/x', html, 'POST')).status).toBe(200);
      expect((await open('/native-preview')).status).toBe(200);
      expect((await open('/native/draw-fish?remainingCapacity=3')).status).toBe(200);
    });

    it('leaves other addresses alone, such as the new one and health checks', async () => {
      for (const host of ['new.example.com', 'healthcheck.railway.app']) {
        expect((await open('/', { ...html, host })).status).toBe(200);
      }
    });
  });
});

describe('the admin on a site of its own', () => {
  let admin: Server;
  beforeAll(async () => {
    admin = createWebServer({
      site: 'admin',
      dist,
      apiTarget: base(api),
      proxySecret: 'secret',
    });
    await listen(admin);
  });
  afterAll(() => admin.close());

  it('passes on admin requests only there', async () => {
    for (const path of [
      '/api/admin/families/mia',
      '/api/admin?x=1',
      '/api/%61dmin/packs',
      '/api//admin/packs',
    ]) {
      const refused = await fetch(base(web) + path);
      expect(refused.status).toBe(404);
      expect(await refused.text()).not.toContain('from api');
    }
    expect(await (await fetch(`${base(web)}/api/administrator`)).text()).toBe('from api');

    const answer = await fetch(`${base(admin)}/api/admin/families/mia`);
    expect(await answer.text()).toBe('from api');
    expect(seen.headers['x-proxy-secret']).toBe('secret');
  });

  it('does not answer pages of another site, the site of the families included', async () => {
    for (const from of ['cross-site', 'same-site']) {
      const { status } = await fetch(`${base(admin)}/api/admin/families/mia`, {
        headers: { 'sec-fetch-site': from },
      });
      expect(status).toBe(403);
    }
  });

  it('stays out of search engines and frames', async () => {
    const page = await fetch(`${base(admin)}/families/mia`, { headers: html });
    expect(await page.text()).toContain('Drawarium');
    expect(page.headers.get('x-robots-tag')).toBe('noindex');
    expect(page.headers.get('x-frame-options')).toBe('DENY');
  });
});
