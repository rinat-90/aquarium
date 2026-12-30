import { inPhoneApp } from './phone-app';
import { wasSignedIn } from './signed-in-hint';

const SOURCES = ['home', 'shared', 'coloring', 'printed', 'guest', 'other'] as const;
type Source = (typeof SOURCES)[number];
type Step = 'visit' | 'fish' | 'account';

/**
 * Which part of the site brought somebody here. Null for a TV and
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
  if (/^\/(login|signup|privacy|terms|feedback)$/.test(path)) return 'other';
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

// Google and Apple open our site anew, which forgets the visit. So where it began travels
// in the address that a new account comes back to, and is removed from it at once.
const NEW_ACCOUNT_PARAM = 'new-from';

/** The address for a new account from Google or Apple to come back to. */
export function newAccountAddress(address: string): string {
  if (!source) return address;
  const url = new URL(address);
  url.searchParams.set(NEW_ACCOUNT_PARAM, source);
  return url.toString();
}

function countNewOtherAccount() {
  const url = new URL(window.location.href);
  const from = url.searchParams.get(NEW_ACCOUNT_PARAM);
  if (from === null) return;
  url.searchParams.delete(NEW_ACCOUNT_PARAM);
  window.history.replaceState(window.history.state, '', url);
  if (SOURCES.some((known) => known === from)) send(`${from}.account`);
}

/** Coming back from Google or Apple without signing in is not another visit. */
const returnedFromSignIn = () => new URLSearchParams(window.location.search).has('error');

/** Counts somebody new opening the site. People with an account here are not news. */
export function countVisit(): void {
  if (navigator.webdriver || inPhoneApp()) return;
  countNewOtherAccount();
  if (wasSignedIn() || !arrivedFromOutside() || returnedFromSignIn()) return;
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
