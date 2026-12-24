import type { Server } from 'node:http';

/** Starts a server on PORT, and stops it when the host asks. */
export function runWebServer(name: string, server: Server) {
  const port = Number(process.env.PORT ?? 4173);

  server.listen(port, process.env.HOST ?? '0.0.0.0', () => {
    console.log(`${name} is running on port ${port}`);
  });

  function stop() {
    server.close(() => process.exit(0));
    server.closeIdleConnections();
    // Live connections from TVs never end by themselves.
    setTimeout(() => process.exit(0), 3000).unref();
  }

  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
}
