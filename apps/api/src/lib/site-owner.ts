/** The person who runs the site: OWNER_EMAIL, or else the one who gets the error alerts. */
export function siteOwnerEmail(): string | undefined {
  return (process.env.OWNER_EMAIL || process.env.ERROR_ALERT_EMAIL)?.trim() || undefined;
}

/**
 * Whether this account may see the visitor numbers. Anyone can type an address when
 * signing up, so only a confirmed one counts.
 */
export function isSiteOwner(user: { email: string; emailVerified: boolean } | null): boolean {
  const owner = siteOwnerEmail()?.toLowerCase();
  return Boolean(owner && user?.emailVerified && user.email.toLowerCase() === owner);
}
