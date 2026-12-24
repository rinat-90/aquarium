import { fileURLToPath } from 'node:url';
import { runWebServer } from '@aquarium/web/server/run.ts';
import { createWebServer } from '@aquarium/web/server/web-server.ts';

runWebServer(
  'Aquarium admin',
  createWebServer({
    site: 'admin',
    dist: fileURLToPath(new URL('../dist', import.meta.url)),
    apiTarget: process.env.API_PROXY_TARGET ?? 'http://localhost:3001',
    proxySecret: process.env.PROXY_SECRET,
  }),
);
