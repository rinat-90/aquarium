import { apiFetch } from './api-client';
import { forgetFirstFish, readFirstFish, saveFirstFish, type FirstFish } from './first-fish';
import { reportError } from './report-error';

const as = (code: string) => ({ Authorization: `Bearer ${code}` });
/** Neither signing up nor the list of aquariums should hang on this. */
const soon = () => AbortSignal.timeout(10_000);

function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_');
}

/** Leave a copy of the fish in this browser with the server. Returns the code for it. */
async function keepFirstFish(): Promise<string | null> {
  const stored = readFirstFish();
  if (!stored) return null;
  const { code = newCode(), type: _type, id: _id, name, artist, ...fish } = stored;
  try {
    // The same code again makes no second copy.
    saveFirstFish({ ...stored, code });
    await apiFetch('/api/waiting-fish', {
      method: 'PUT',
      headers: as(code),
      signal: soon(),
      body: JSON.stringify({
        ...fish,
        name: name?.trim() || undefined,
        artist: artist?.trim() || undefined,
      }),
    });
    return code;
  } catch (error) {
    // It still waits in this browser, as long as the email is opened here.
    reportError(error);
    return null;
  }
}

/**
 * Where the link in the confirmation email leads. The email may be opened on
 * another device, so the fish made here goes along.
 */
export async function confirmedAddress(redirectTo: string): Promise<string> {
  const address = new URL(redirectTo, window.location.origin);
  const code = await keepFirstFish();
  // The server takes it out again before anyone sees the address.
  if (code) address.searchParams.set('waitingFish', code);
  return address.toString();
}

/** The fish made before signing in, on this device or on another one. */
export async function findWaitingFish(): Promise<FirstFish | null> {
  const here = readFirstFish();
  try {
    const { settled, fish } = await apiFetch<{
      settled: boolean;
      fish: (Omit<FirstFish, 'type'> & { id: string }) | null;
    }>('/api/waiting-fish', {
      headers: here?.code ? as(here.code) : undefined,
      signal: soon(),
    });
    if (here && !settled) return here;
    // Another device has put it in an aquarium already.
    if (here) forgetFirstFish();
    return fish && { ...fish, type: 'drawn' };
  } catch (error) {
    reportError(error);
    return here;
  }
}

/** It moved in, or nobody wants it. No device offers it again. */
export function settleWaitingFish(fish: FirstFish) {
  if (!fish.id) forgetFirstFish();
  if (!fish.id && !fish.code) return;
  void apiFetch('/api/waiting-fish/settle', {
    method: 'POST',
    headers: fish.code ? as(fish.code) : undefined,
    body: JSON.stringify({ id: fish.id }),
    // The page may be left right after this.
    keepalive: true,
  }).catch(reportError);
}
