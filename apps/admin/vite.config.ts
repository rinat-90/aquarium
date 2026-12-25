import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { compressBuild } from '@aquarium/web/server/compress-build.ts';

/** A compressed copy of every file, which the production server sends. */
function compressed(): Plugin {
  let dist = '';
  return {
    name: 'compressed',
    apply: 'build',
    configResolved(config) {
      dist = resolve(config.root, config.build.outDir);
    },
    closeBundle: () => compressBuild(dist),
  };
}

export default defineConfig({
  // Lets an error report say which version it came from. Railway sets the commit.
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(
      process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7) ?? '',
    ),
  },

  plugins: [react(), compressed()],

  // The parts that come from the web app must share these with the admin's own code.
  resolve: { dedupe: ['react', 'react-dom', 'react-router'] },

  // The pictures of themes, animals and decorations.
  publicDir: '../web/public',

  server: {
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET ?? 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});
