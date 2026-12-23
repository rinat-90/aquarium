const HOME = '/aquariums';

/**
 * Where to go after signing in. Only paths inside the app are allowed, so a
 * crafted link can't send someone to another site.
 */
export function safeRedirect(target: string | null | undefined): string {
  if (!target || !/^\/(?![/\\])/.test(target) || /[\\\p{Cc}]/u.test(target)) return HOME;
  if (/^\/(?:login|signup)(?:[/?#]|$)/.test(target)) return HOME;
  return target;
}

/** The sign-in address that brings people back to the page they asked for. */
export function loginPath(target: string): string {
  const redirect = safeRedirect(target);
  return redirect === HOME ? '/login' : `/login?redirect=${encodeURIComponent(redirect)}`;
}
