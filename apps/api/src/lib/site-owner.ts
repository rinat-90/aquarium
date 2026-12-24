/**
 * The person who runs the site, who may see the visitor numbers. It is the address
 * in OWNER_EMAIL, or else the one that gets the error alerts. Anyone can type an
 * address when signing up, so only a confirmed one counts.
 */
export function isSiteOwner(user: { email: string; emailVerified: boolean } | null): boolean {
  const owner = (process.env.OWNER_EMAIL || process.env.ERROR_ALERT_EMAIL)?.trim().toLowerCase();
  return Boolean(owner && user?.emailVerified && user.email.toLowerCase() === owner);
}
