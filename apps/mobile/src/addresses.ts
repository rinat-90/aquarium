/** Whether an address is a page of our site, and not one that only looks like it. */
export function isOurs(url: string, site: string): boolean {
  return (
    url === site || [`${site}/`, `${site}?`, `${site}#`].some((start) => url.startsWith(start))
  );
}

/** What to do when the page wants to go somewhere: only our own pages open in the app. */
export function whereToOpen(url: string, site: string): 'here' | 'outside' | 'nowhere' {
  if (isOurs(url, site) || /^about:(blank|srcdoc)$/.test(url) || url.startsWith(`blob:${site}/`)) {
    return 'here';
  }
  return /^(https?|mailto|tel):/.test(url) ? 'outside' : 'nowhere';
}

/** The code or the problem in the address that the browser opens the app with. */
export function readSignIn(address: string): { code?: string; error?: string } {
  // An iPhone keeps the "#" that Google ends its address with.
  const params = new URLSearchParams(address.split('#', 1)[0]?.split('?')[1] ?? '');
  const code = params.get('code');
  return code ? { code } : { error: params.get('error') ?? 'failed' };
}

/**
 * Pages that have no way back of their own. In a browser its Back button does this,
 * and an iPhone has none.
 */
export const needsBackButton = (path: string) =>
  /^\/(coloring-pages(\/[^/]+)?|privacy|terms|feedback)\/?$/.test(path);

/** A name that is safe for a file on the phone. */
export const safeFileName = (name: string) =>
  name.replace(/[^\w.-]+/g, '-').replace(/^[.-]+/, '') || 'drawarium';
