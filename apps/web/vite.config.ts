import { resolve } from 'node:path';
import { defineConfig, type Plugin, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';
import { writeColoringHtml } from './server/coloring-html.ts';
import { compressBuild } from './server/compress-build.ts';

const API_TARGET = process.env.API_PROXY_TARGET ?? 'http://localhost:3001';

export const createProxy = (): Record<string, string | ProxyOptions> => ({
  '/api': {
    target: API_TARGET,
    changeOrigin: true,
  },

  '/content': {
    target: API_TARGET,
    changeOrigin: true,
  },

  '/aquariums': {
    target: API_TARGET,
    changeOrigin: true,

    // Only proxy API requests, not browser page navigation.
    bypass(req) {
      const accept = req.headers.accept ?? '';

      if (accept.includes('text/html')) {
        return '/index.html';
      }
    },
  },

  // Match /fish and /fish/... but NOT /fish-templates/...
  '^/fish(?:/|$)': {
    target: API_TARGET,
    changeOrigin: true,

    // Let React Router handle browser page navigation.
    bypass(req) {
      const accept = req.headers.accept ?? '';

      if (accept.includes('text/html')) {
        return '/index.html';
      }
    },
  },

  '/socket.io': {
    target: API_TARGET,
    changeOrigin: true,
    ws: true,
  },
});

/**
 * Pages of their own for search engines, then a compressed copy of every file.
 * The production server sends the copies, which are about a quarter of the size.
 */
function finishedBuild(): Plugin {
  let dist = '';
  return {
    name: 'finished-build',
    apply: 'build',
    configResolved(config) {
      dist = resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      await writeColoringHtml(dist);
      await compressBuild(dist);
    },
  };
}

export default defineConfig({
  // Lets an error report say which version it came from. Railway sets the commit.
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(
      process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7) ?? '',
    ),
  },

  plugins: [react(), finishedBuild()],

  build: {
    // A TV keeps the browser it was sold with. This is the one in Samsung TVs
    // from 2021, and it also rewrites the CSS. Newer functions are in src/old-browsers.ts.
    target: 'chrome76',
  },

  server: {
    host: '0.0.0.0',

    // Allow Cloudflare HTTPS tunnels.
    allowedHosts: ['.trycloudflare.com'],

    proxy: createProxy(),
  },
});
