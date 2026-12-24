/** The languages of the site. English comes first: it is what everyone else gets. */
export const LANGUAGES = ['en', 'ru'] as const;
export type Language = (typeof LANGUAGES)[number];

/** Set only when somebody picks a language. The server reads it too, for pages and emails. */
export const LANGUAGE_COOKIE = 'drawarium-language';

const isLanguage = (value: unknown): value is Language =>
  LANGUAGES.some((known) => known === value);

export function toLanguage(value: string | null | undefined): Language | null {
  return isLanguage(value) ? value : null;
}

/** The language in the text of a Cookie header, or null when none was picked. */
export function pickedLanguage(cookies: string | null | undefined): Language | null {
  const picked = cookies?.split(';').find((cookie) => cookie.trim().startsWith(LANGUAGE_COOKIE));
  return toLanguage(picked?.split('=')[1]?.trim());
}

/** The first language of the browser that the site also has. */
export function browserLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const language = toLanguage(tag.trim().toLowerCase().split(/[-_]/)[0]);
    if (language) return language;
  }
  return 'en';
}

/** The language for whoever sent a request with these headers. */
export function requestLanguage(
  cookies: string | null | undefined,
  acceptLanguage: string | null | undefined,
): Language {
  // Browsers send the languages in order of preference.
  const preferred = (acceptLanguage ?? '').split(',').map((part) => part.split(';')[0] ?? '');
  return pickedLanguage(cookies) ?? browserLanguage(preferred);
}
