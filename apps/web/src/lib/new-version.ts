const RELOADS = 'drawarium-reloads';
/** How long to wait before each reload. A weak connection may need more than one. */
const WAIT_MS = [0, 2_000, 5_000];
/** A failure this long after the last reload is a new problem. */
const FORGET_AFTER_MS = 60_000;

let reloading = false;

/** The code of a page could not be loaded. Every browser words it differently. */
function isMissingPageCode(error: unknown): boolean {
  return (
    error instanceof Error &&
    /dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(
      error.message,
    )
  );
}

/**
 * Each release replaces the built files, so a page opened before it can no longer
 * load the others. A weak connection can lose a file too, and Firefox does not ask
 * for it again on the same page. Reloading helps in both cases. Returns false when
 * the error is something else or reloading has not helped.
 */
export function reloadForMissingCode(
  error: unknown,
  reload: () => void = () => window.location.reload(),
): boolean {
  if (!isMissingPageCode(error) || !navigator.onLine) return false;
  // Other parts of the page can fail while it waits.
  if (reloading) return true;
  let wait: number | undefined;
  try {
    const [count = 0, last = 0] = (sessionStorage.getItem(RELOADS) ?? '').split(' ').map(Number);
    const tried = Date.now() - last < FORGET_AFTER_MS ? count : 0;
    wait = WAIT_MS[tried];
    if (wait === undefined) return false;
    sessionStorage.setItem(RELOADS, `${tried + 1} ${Date.now() + wait}`);
  } catch {
    // Without a record of the last reload, the page could reload forever.
    return false;
  }
  reloading = true;
  if (wait) setTimeout(reload, wait);
  else reload();
  return true;
}

/**
 * Whether the server has a later release than this page. Built files have a new name
 * in each release, so the start page of a later one asks for files this page lacks.
 */
export async function hasNewRelease(): Promise<boolean> {
  try {
    const response = await fetch('/index.html', { cache: 'no-cache' });
    if (!response.ok) return false;
    const files = (await response.text()).match(/\/assets\/[^"']+\.(?:js|css)/g) ?? [];
    return files.some((file) => !document.querySelector(`[src="${file}"], [href="${file}"]`));
  } catch {
    return false;
  }
}
