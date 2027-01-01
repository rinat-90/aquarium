/**
 * The iPhone, iPad and Android app shows this site in its own window and adds what
 * only a phone can do. This is the only place that talks to it. The other side is
 * apps/mobile/src/bridge.ts, and an app from the store can be older than this page.
 */
type AppWindow = Window & { ReactNativeWebView?: { postMessage: (message: string) => void } };

type Request =
  | { type: 'google'; challenge: string; email?: string }
  | { type: 'apple'; challenge: string; email?: string }
  | { type: 'photo' }
  | { type: 'share-link'; title: string; url: string }
  | { type: 'share-file'; name: string; mimeType: string; base64: string }
  | { type: 'print'; url: string }
  | { type: 'save'; url: string; name: string };

type Answer = { type: 'answer'; id: string; value?: unknown; error?: string };

const EVENT = 'drawarium-app';

/** Whether this page is open in the app. Its name is in the browser's description of itself. */
export const inPhoneApp = (): boolean =>
  / DrawariumApp\/\d/.test(navigator.userAgent) &&
  (window as AppWindow).ReactNativeWebView !== undefined;

const send = (message: object) =>
  (window as AppWindow).ReactNativeWebView?.postMessage(JSON.stringify(message));

/** Asks the app to do something, and waits for as long as the person takes. */
function ask<T>(request: Request): Promise<T> {
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const listen = (event: Event) => {
      const answer = (event as CustomEvent<Answer>).detail;
      if (answer?.type !== 'answer' || answer.id !== id) return;
      window.removeEventListener(EVENT, listen);
      if (answer.error !== undefined) reject(new Error(answer.error));
      else resolve(answer.value as T);
    };
    window.addEventListener(EVENT, listen);
    send({ ...request, id });
  });
}

/** Which page is open, and whether the app shows its own tabs under it. */
export const tellAppPage = (path: string) => send({ type: 'page', path });
export const tellAppTabs = (shown: boolean) => send({ type: 'tabs', shown });

/** An aquarium fills the whole screen of a phone, which the app then turns on its side. */
export const tellAppLandscape = (on: boolean) => send({ type: 'landscape', on });

/** Somebody pressed a tab of the app. */
export function onAppTab(open: (path: string) => void) {
  window.addEventListener(EVENT, (event) => {
    const message = (event as CustomEvent<{ type: string; path?: string }>).detail;
    if (message?.type === 'go' && message.path?.startsWith('/')) open(message.path);
  });
}

/** A photo from the phone's own camera, or null if the person closed it. */
export async function takePhotoInApp(): Promise<File | null> {
  const photo = await ask<{ base64: string; mimeType: string } | null>({ type: 'photo' });
  if (!photo) return null;
  const bytes = Uint8Array.from(atob(photo.base64), (character) => character.charCodeAt(0));
  return new File([bytes], 'fish-drawing.jpg', { type: photo.mimeType });
}

export const shareLinkInApp = (title: string, url: string) =>
  ask<void>({ type: 'share-link', title, url });

export async function shareFileInApp(blob: Blob, name: string): Promise<void> {
  const address = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.readAsDataURL(blob);
  });
  const base64 = address.slice(address.indexOf(',') + 1);
  // Recorders add their settings after a semicolon.
  const mimeType = blob.type.split(';')[0] ?? blob.type;
  await ask<void>({ type: 'share-file', name, mimeType, base64 });
}

const fullAddress = (path: string) => new URL(path, window.location.origin).toString();

export const printInApp = (pdf: string) => ask<void>({ type: 'print', url: fullAddress(pdf) });

export const saveInApp = (file: string, name: string) =>
  ask<void>({ type: 'save', url: fullAddress(file), name });

const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

/** The first comes from the phone's browser, the second from the iPhone itself. */
type SignInAnswer =
  | { code?: string; error?: string }
  | { identityToken: string; appleCode: string; firstName?: string; lastName?: string };

const post = (path: string, body: object) =>
  fetch(`/api/app-sign-in/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  });

/**
 * Google refuses to work in an app's window, so the app opens the phone's browser. For
 * Apple, an iPhone has a window of its own. Only this page knows the secret, so nobody
 * else can use the answer. See apps/api/src/lib/app-sign-in.ts.
 * Returns null, or a code that signInProblem explains.
 */
export async function signInWithPhoneApp(
  type: 'google' | 'apple',
  email?: string,
): Promise<string | null> {
  const secret = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  const challenge = toBase64Url(new Uint8Array(digest));
  const answer = await ask<SignInAnswer>({ type, challenge, email });

  if ('identityToken' in answer) {
    const { appleCode: code, identityToken, firstName, lastName } = answer;
    const response = await post('apple', { identityToken, code, firstName, lastName, secret });
    if (response.ok) return null;
    const { error } = (await response.json().catch(() => ({}))) as { error?: string };
    return error ?? 'failed';
  }
  // An iPhone keeps the "#" that Google ends its address with, and the first app sends it along.
  const code = answer.code?.split('#', 1)[0];
  if (!code) return answer.error?.split('#', 1)[0] || 'failed';
  const response = await post('exchange', { code, secret });
  return response.ok ? null : 'failed';
}
