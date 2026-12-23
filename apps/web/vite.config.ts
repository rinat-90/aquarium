import { defineConfig, type Plugin, type ProxyOptions } from 'vite';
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

/** How long browsers may reuse a file from the production build without asking again. */
export function cacheControlFor(path: string, contentType: string): string | null {
  // A missing file is answered with index.html, which must never be kept.
  if (contentType.includes('text/html')) return null;
  // Built files carry a content hash in their name, so they never change.
  if (path.startsWith('/assets/')) return 'public, max-age=31536000, immutable';
  // Other pictures keep their name when they change.
  if (/^\/[^?]*\.(webp|png|svg)$/.test(path)) {
    return 'public, max-age=3600, stale-while-revalidate=604800';
  }
  return null;
}

// Production serves the build with `vite preview`, which marks every file no-cache.
const cacheBuiltFiles = (): Plugin => ({
  name: 'cache-built-files',
  configurePreviewServer(server) {
    server.middlewares.use((req, res, next) => {
      const path = (req.url ?? '').split('?')[0];
      const writeHead = res.writeHead;
      res.writeHead = function (this: typeof res, ...args: unknown[]) {
        const headers = args.find(
          (arg): arg is Record<string, string> => typeof arg === 'object' && arg !== null,
        );
        const type = String(headers?.['Content-Type'] ?? res.getHeader('Content-Type') ?? '');
        const status = Number(args[0]);
        const value = status === 200 || status === 304 ? cacheControlFor(path, type) : null;
        if (value) {
          if (headers) headers['Cache-Control'] = value;
          else res.setHeader('Cache-Control', value);
        }
        return writeHead.apply(this, args as Parameters<typeof writeHead>);
      } as typeof writeHead;
      next();
    });
  },
});

export default defineConfig({
  // Lets an error report say which version it came from. Railway sets the commit.
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(
      process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7) ?? '',
    ),
  },

  plugins: [react(), cacheBuiltFiles()],

  server: {
    host: '0.0.0.0',

    // Allow Cloudflare HTTPS tunnels.
    allowedHosts: ['.trycloudflare.com'],

    proxy: createProxy(),
  },

  preview: {
    allowedHosts: ['aquariumweb-production.up.railway.app', '.trycloudflare.com'],

    proxy: createProxy(),
  },
});
