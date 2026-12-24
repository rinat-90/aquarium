const HOME = '/aquariums';

/**
 * Where to go after signing in. Only paths inside the app are allowed, so a
 * crafted link can't send someone to another site.
 */
export function safeRedirect(target: string | null | undefined): string {
  if (!target || !/^\/(?![/\\])/.test(target) || /[\\\p{Cc}]/u.test(target)) return HOME;
  if (/^\/(?:login|signup|verify-email)(?:[/?#]|$)/.test(target)) return HOME;
  return target;
}

/**
 * An email link that is too old or was used up opens its page with an error in
 * the address. Returns that page without it.
 */
export function withoutLinkError(target: string): { path: string; brokenLink: boolean } {
  const url = new URL(target, window.location.origin);
  const error = url.searchParams.get('error');
  if (error !== 'TOKEN_EXPIRED' && error !== 'INVALID_TOKEN') {
    return { path: target, brokenLink: false };
  }
  url.searchParams.delete('error');
  return { path: url.pathname + url.search, brokenLink: true };
}

function withRedirect(path: string, target: string | null | undefined, params = {}): string {
  const query = new URLSearchParams(params);
  const redirect = safeRedirect(target);
  if (redirect !== HOME) query.set('redirect', redirect);
  return query.size > 0 ? `${path}?${query}` : path;
}

/** The sign-in address that brings people back to the page they asked for. */
export const loginPath = (target: string | null) => withRedirect('/login', target);

/** The same for people who don't have an account yet. */
export const signupPath = (target: string | null) => withRedirect('/signup', target);

/** "Check your email", which still knows the page they asked for. */
export const verifyEmailPath = (email: string, target: string | null) =>
  withRedirect('/verify-email', target, { email });
