import { useSyncExternalStore } from 'react';

import { inPhoneApp } from './phone-app';

/** Chrome and other Android browsers send this when the site can be installed. */
type InstallPromptEvent = Event & { prompt: () => Promise<unknown> };

/** Android installs with one tap. An iPhone only lets people do it by hand. */
export type InstallWay = 'one-tap' | 'by-hand' | null;

const DISMISSED_KEY = 'drawarium-install-hint-closed';

let androidPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function isInstalled(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isAppleTouchDevice(): boolean {
  if (/iPhone|iPad|iPod/.test(navigator.userAgent)) return true;
  // An iPad says that it is a Mac, but no Mac has a touch screen.
  return /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
}

function installWay(): InstallWay {
  if (inPhoneApp() || isInstalled()) return null;
  if (androidPrompt) return 'one-tap';
  return isAppleTouchDevice() ? 'by-hand' : null;
}

export function useInstallWay(): InstallWay {
  return useSyncExternalStore(subscribe, installWay);
}

/** The browser sends its event once, often before any page is on screen. */
export function listenForInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    if (!/Android/i.test(navigator.userAgent)) return;
    // The app asks at a better moment than the browser's own banner.
    event.preventDefault();
    androidPrompt = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    androidPrompt = null;
    notify();
  });
}

export async function installOnAndroid() {
  const event = androidPrompt;
  if (!event) return;
  // Each event can be used once. After a refusal the browser sends a new one later.
  androidPrompt = null;
  try {
    await event.prompt();
  } finally {
    notify();
  }
}

export function wasHintClosed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) !== null;
  } catch {
    return false;
  }
}

export function rememberHintClosed() {
  try {
    localStorage.setItem(DISMISSED_KEY, '1');
  } catch {
    // It comes back on the next visit.
  }
}
