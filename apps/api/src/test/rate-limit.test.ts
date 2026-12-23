import Fastify from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clientIp } from '../lib/client-ip.js';
import { createCounter, pairingLimit, registerRateLimit } from '../lib/rate-limit.js';

afterEach(() => vi.unstubAllEnvs());

describe('visitor address', () => {
  const fromWebServer = {
    'x-real-ip': '152.55.184.86',
    'x-client-ip': '203.0.113.7',
    'x-proxy-secret': 'shared-secret',
  };

  it('believes the web server only with the shared secret', () => {
    vi.stubEnv('PROXY_SECRET', 'shared-secret');
    expect(clientIp(fromWebServer, '100.64.0.1')).toBe('203.0.113.7');
    expect(clientIp({ ...fromWebServer, 'x-proxy-secret': 'guess' }, '100.64.0.1')).toBe(
      '152.55.184.86',
    );
    vi.stubEnv('PROXY_SECRET', '');
    expect(clientIp({ ...fromWebServer, 'x-proxy-secret': '' }, '100.64.0.1')).toBe(
      '152.55.184.86',
    );
  });

  it('ignores values that are not addresses', () => {
    expect(clientIp({ 'x-real-ip': 'nonsense' }, '::ffff:127.0.0.1')).toBe('127.0.0.1');
    expect(clientIp({}, undefined)).toBe('unknown');
  });

  it('counts one IPv6 network as one visitor', () => {
    const first = clientIp({ 'x-real-ip': '2001:db8:1:2:aaaa::1' }, undefined);
    expect(first).toBe('2001:db8:1:2::');
    expect(clientIp({ 'x-real-ip': '2001:0DB8:0001:0002::9' }, undefined)).toBe(first);
    expect(clientIp({ 'x-real-ip': '2001:db8:1:3::1' }, undefined)).not.toBe(first);
    expect(clientIp({}, '::1')).toBe('0:0:0:0::');
  });
});

describe('request limits', () => {
  it('refuses one busy visitor and keeps serving the others', async () => {
    const app = Fastify();
    await registerRateLimit(app);
    app.post('/pair', pairingLimit, async () => ({ ok: true }));
    const send = (ip: string) =>
      app.inject({ method: 'POST', url: '/pair', headers: { 'x-real-ip': ip } });
    try {
      for (let i = 0; i < 20; i++) expect((await send('203.0.113.1')).statusCode).toBe(200);
      const refused = await send('203.0.113.1');
      expect(refused.statusCode).toBe(429);
      expect(refused.headers['retry-after']).toBeDefined();
      expect(refused.json().message).toContain('Too many requests');
      expect((await send('203.0.113.2')).statusCode).toBe(200);
    } finally {
      await app.close();
    }
  });
});

describe('event counter', () => {
  it('starts again after the window', () => {
    const allow = createCounter(2, 1000);
    expect([allow('a', 0), allow('a', 1), allow('a', 2), allow('b', 2)]).toEqual([
      true,
      true,
      false,
      true,
    ]);
    expect(allow('a', 1000)).toBe(true);
  });

  it('forgets the oldest key instead of growing forever', () => {
    const allow = createCounter(1, 1000, 2);
    allow('a', 0);
    allow('b', 0);
    allow('c', 0);
    expect(allow('b', 1)).toBe(false);
    expect(allow('a', 1)).toBe(true);
  });
});
