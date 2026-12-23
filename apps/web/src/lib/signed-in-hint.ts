// The session cookie is hidden from the page. This only remembers whether the
// home address should wait for the session check or show the landing page at once.
const SIGNED_IN_KEY = 'drawarium-signed-in';

export function wasSignedIn(): boolean {
  try {
    return localStorage.getItem(SIGNED_IN_KEY) !== null;
  } catch {
    return false;
  }
}

export function rememberSignedIn(signedIn: boolean) {
  try {
    if (signedIn) localStorage.setItem(SIGNED_IN_KEY, '1');
    else localStorage.removeItem(SIGNED_IN_KEY);
  } catch {
    // Without storage the landing page shows briefly before the aquariums.
  }
}
