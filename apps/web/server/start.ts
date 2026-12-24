import { fileURLToPath } from 'node:url';
import { runWebServer } from './run.ts';
import { createWebServer } from './web-server.ts';

runWebServer(
  'Aquarium web',
  createWebServer({
    site: 'families',
    dist: fileURLToPath(new URL('../dist', import.meta.url)),
    apiTarget: process.env.API_PROXY_TARGET ?? 'http://localhost:3001',
    proxySecret: process.env.PROXY_SECRET,
    moved: { fromHost: 'aquariumweb-production.up.railway.app', to: 'https://drawarium.app' },
  }),
);
