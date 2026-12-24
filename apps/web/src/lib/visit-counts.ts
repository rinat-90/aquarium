import { wasSignedIn } from './signed-in-hint';

type Source = 'home' | 'shared' | 'coloring' | 'printed' | 'guest' | 'other';
type Step = 'visit' | 'fish' | 'account';

/**
 * Which part of the site brought somebody here. Null for a TV, the iPhone app and
 * the pages that open from our own emails, which bring nobody new.
 */
export function visitSource(pathname: string): Source | null {
  const path = pathname.replace(/\/+$/, '');
  if (path === '') return 'home';
  if (path.startsWith('/f/')) return 'shared';
  if (path.startsWith('/join/')) return 'guest';
  // The address in the code on every printed page.
  if (/^\/coloring-pages\/[^/]+\/scan$/.test(path)) return 'printed';
  if (/^\/coloring-pages(\/|$)/.test(path)) return 'coloring';
  if (/^\/(login|signup|privacy|terms)$/.test(path)) return 'other';
  return null;
}

// Kept only in the memory of this page: closing or reloading it forgets the visit.
let source: Source | null = null;
const counted = new Set<Step>();

/** Adds one to a daily total on our server. It sends no cookie and nothing about the visitor. */
function send(name: string) {
  try {
    void fetch('/api/visits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      keepalive: true,
      body: JSON.stringify({ name }),
    }).catch(() => undefined);
  } catch {
    // A missing count never disturbs the page.
  }
}

function arrivedFromOutside(): boolean {
  const [opened] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  if (opened?.type === 'reload' || opened?.type === 'back_forward') return false;
  return !document.referrer.startsWith(`${window.location.origin}/`);
}

/** Counts somebody new opening the site. People with an account here are not news. */
export function countVisit(): void {
  if (navigator.webdriver || wasSignedIn() || !arrivedFromOutside()) return;
  // A browser may load a page in advance that nobody ends up opening.
  if ((document as Document & { prerendering?: boolean }).prerendering) {
    document.addEventListener('prerenderingchange', countVisit, { once: true });
    return;
  }
  source = visitSource(window.location.pathname);
  countStep('visit');
}

/** Counts how far a visit got, each step once. */
export function countStep(step: Step): void {
  if (!source || counted.has(step)) return;
  counted.add(step);
  send(`${source}.${step}`);
}

/** Counts a coloring page being printed or saved, whoever does it. */
export function countPrint(): void {
  send('print');
}
