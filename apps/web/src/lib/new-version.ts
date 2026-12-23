const RELOADED_AT = 'drawarium-reloaded-at';
/** A second failure this soon means that reloading does not help. */
const RETRY_AFTER_MS = 60_000;

/** The code of a page could not be loaded. Every browser words it differently. */
export function isMissingPageCode(error: unknown): boolean {
  return (
    error instanceof Error &&
    /dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(
      error.message,
    )
  );
}

/**
 * Each release replaces the built files, so a page opened before it can no longer
 * load the others. Reloading brings the new version. Returns false when the error
 * is something else or a reload has just been tried.
 */
export function reloadForNewVersion(
  error: unknown,
  reload: () => void = () => window.location.reload(),
): boolean {
  if (!isMissingPageCode(error) || !navigator.onLine) return false;
  try {
    const last = Number(sessionStorage.getItem(RELOADED_AT) ?? 0);
    if (Date.now() - last < RETRY_AFTER_MS) return false;
    sessionStorage.setItem(RELOADED_AT, String(Date.now()));
  } catch {
    // Without a record of the last reload, the page could reload forever.
    return false;
  }
  reload();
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
