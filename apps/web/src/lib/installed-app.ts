import { listenForInstallPrompt } from './install-offer';
import { hasNewRelease } from './new-version';
import { t } from '../i18n';

const CHECK_EVERY_MS = 60 * 60 * 1000;

/** TVs and the pages inside the iPhone app have nobody to press Update and are never installed. */
export function isInstallable(userAgent: string, pathname: string): boolean {
  if (/web0s|webos|netcast|smart-?tv|tizen|hbbtv/i.test(userAgent)) return false;
  return !/^\/(tv\/?$|native)/.test(pathname);
}

function showUpdate(onLater: () => void) {
  const prompt = document.createElement('div');
  prompt.setAttribute('role', 'status');
  prompt.style.cssText =
    'position:fixed;bottom:calc(16px + env(safe-area-inset-bottom, 0px));left:16px;right:16px;z-index:2147483647;max-width:420px;margin:auto;padding:14px 16px;border-radius:16px;background:var(--raised);color:var(--text);box-shadow:var(--shadow-float);display:flex;align-items:center;gap:12px;font:14px var(--font)';
  const label = document.createElement('span');
  label.textContent = t('A new Drawarium version is ready.');
  label.style.flex = '1';
  const later = document.createElement('button');
  later.textContent = t('Later');
  const update = document.createElement('button');
  update.textContent = t('Update');
  for (const button of [later, update]) {
    button.type = 'button';
    button.style.cssText =
      'min-height:44px;border:0;border-radius:var(--radius-control);padding:10px 14px;cursor:pointer;font:inherit';
  }
  update.style.background = 'var(--accent)';
  update.style.color = 'var(--on-accent)';
  later.style.background = 'var(--raised-hover)';
  later.style.color = 'var(--text)';
  later.addEventListener('click', () => {
    prompt.remove();
    onLater();
  });
  update.addEventListener('click', () => window.location.reload());
  prompt.append(label, later, update);
  document.body.append(prompt);
}

/**
 * An installed app stays in the phone's memory for days, so it asks the server
 * whether it is still the current version whenever someone comes back to it.
 */
export function watchForNewRelease() {
  let quietUntil = 0;
  let busy = false;

  async function check() {
    if (busy || document.visibilityState !== 'visible' || !navigator.onLine) return;
    if (Date.now() < quietUntil) return;
    busy = true;
    if (await hasNewRelease()) {
      // Stays busy while the question is on screen.
      showUpdate(() => {
        quietUntil = Date.now() + CHECK_EVERY_MS;
        busy = false;
      });
    } else {
      busy = false;
    }
  }

  document.addEventListener('visibilitychange', () => void check());
  window.addEventListener('online', () => void check());
  window.setInterval(() => void check(), CHECK_EVERY_MS);
}

async function registerOfflinePage() {
  const registration = await navigator.serviceWorker.register('/sw.js');
  // It only holds the offline page, so a new one can take over at any time.
  const activate = (worker: ServiceWorker | null) => worker?.postMessage({ type: 'SKIP_WAITING' });
  activate(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const installing = registration.installing;
    installing?.addEventListener('statechange', () => {
      if (installing.state === 'installed') activate(installing);
    });
  });
}

export function startInstalledApp() {
  if (!isInstallable(navigator.userAgent, window.location.pathname)) return;
  watchForNewRelease();
  listenForInstallPrompt();
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    registerOfflinePage().catch((error: unknown) => {
      console.warn('Drawarium service worker registration failed:', error);
    });
  });
}
