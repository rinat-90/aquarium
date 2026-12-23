import { defineConfig, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';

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

export default defineConfig({
  // Lets an error report say which version it came from. Railway sets the commit.
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(
      process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7) ?? '',
    ),
  },

  plugins: [react()],

  server: {
    host: '0.0.0.0',

    // Allow Cloudflare HTTPS tunnels.
    allowedHosts: ['.trycloudflare.com'],

    proxy: createProxy(),
  },
});
