import { fileURLToPath } from 'node:url';
import { createWebServer } from './web-server.ts';

const port = Number(process.env.PORT ?? 4173);

const server = createWebServer({
  dist: fileURLToPath(new URL('../dist', import.meta.url)),
  apiTarget: process.env.API_PROXY_TARGET ?? 'http://localhost:3001',
  proxySecret: process.env.PROXY_SECRET,
  moved: { fromHost: 'aquariumweb-production.up.railway.app', to: 'https://drawarium.app' },
});

server.listen(port, process.env.HOST ?? '0.0.0.0', () => {
  console.log(`Aquarium web is running on port ${port}`);
});

function stop() {
  server.close(() => process.exit(0));
  server.closeIdleConnections();
  // Live connections from TVs never end by themselves.
  setTimeout(() => process.exit(0), 3000).unref();
}

process.once('SIGTERM', stop);
process.once('SIGINT', stop);
