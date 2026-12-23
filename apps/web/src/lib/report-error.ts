type Source = 'web' | 'tv' | 'app';

const MAX_REPORTS_PER_PAGE_LOAD = 5;

const sent = new Set<string>();
let started = false;

export function sourceForPath(pathname: string): Source {
  if (/^\/native(-preview|\/)/.test(pathname)) return 'app';
  if (/^\/tv(\/|$)/.test(pathname) && !/^\/tv\/(manage|pair)(\/|$)/.test(pathname)) return 'tv';
  return 'web';
}

/** Lost connections, refused permissions and other things we cannot fix. */
export function isWorthReporting(error: Error): boolean {
  // The server reports its own failures, and a 4xx answer is a normal refusal.
  if ('status' in error && typeof error.status === 'number') return false;
  if (['AbortError', 'NotAllowedError'].includes(error.name)) return false;
  if (/^(Failed to fetch|Load failed|NetworkError\b.*|Script error\.?)$/.test(error.message)) {
    return false;
  }
  // The same for errors that carry the status in their text, such as a missing drawing.
  if (/\(\d{3}\)$/.test(error.message)) return false;
  if (error.message.startsWith('ResizeObserver loop')) return false;
  // Browser extensions run inside the page, but are not our code.
  return !/\b[a-z-]+-extension:\/\//.test(error.stack ?? '');
}

/**
 * Tell our own server that something broke. It sends no name, email, drawing or
 * cookie, and reporting itself never disturbs the page.
 */
export function reportError(error: unknown): void {
  if (!started || !navigator.onLine) return;
  try {
    const known = error instanceof Error ? error : new Error(String(error));
    const key = `${known.name}: ${known.message}`;
    if (!isWorthReporting(known) || sent.has(key) || sent.size >= MAX_REPORTS_PER_PAGE_LOAD) {
      return;
    }
    sent.add(key);

    void fetch('/api/error-reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      keepalive: true,
      body: JSON.stringify({
        source: sourceForPath(window.location.pathname),
        name: known.name.slice(0, 80),
        message: known.message.slice(0, 1000),
        stack: known.stack?.slice(0, 6000),
        page: window.location.pathname.slice(0, 300),
        version: import.meta.env.VITE_APP_VERSION || undefined,
      }),
    }).catch(() => undefined);
  } catch {
    // Nothing more can be done here.
  }
}

/** Catch everything that no page handles itself. */
export function startErrorReports(): void {
  if (started) return;
  started = true;
  window.addEventListener('error', (event) => reportError(event.error ?? event.message));
  window.addEventListener('unhandledrejection', (event) => reportError(event.reason));
}
