import {
  browserLanguage,
  LANGUAGE_COOKIE,
  pickedLanguage,
  toLanguage,
  type Language,
} from '@aquarium/aquarium-engine/language';

/**
 * English is written in the code, and each other language is a list from the English
 * words to its own. Only people who read that language download the list.
 *
 * - `t('Draw a fish')` in a component or function gives the words in their language.
 * - `msg('Draw a fish')` marks words in a constant, for `t` to translate where they are shown.
 *   Constants are made before the list has arrived, so `t` does not work there.
 * - `t('Name##aquarium')` tells apart English words that need different translations.
 *   Nobody sees the part from ## on.
 *
 * src/test/translations.test.ts finds words without a translation.
 */
export type Message = string | readonly [one: string, few: string, many: string];
export type Messages = Record<string, Message>;
type Values = Record<string, string | number>;

const YEAR_IN_SECONDS = 365 * 24 * 60 * 60;

function chooseLanguage(): Language {
  const { pathname, search } = window.location;
  // The iPhone app shows these pages between its own screens, which are in English.
  if (pathname.startsWith('/native')) return 'en';
  return (
    toLanguage(new URLSearchParams(search).get('lang')) ??
    pickedLanguage(document.cookie) ??
    browserLanguage(navigator.languages ?? [navigator.language])
  );
}

let language: Language = chooseLanguage();
let messages: Messages | null = null;

export const currentLanguage = () => language;

/** Exported for tests. The app calls `loadLanguage`. */
export function applyMessages(next: Language, list: Messages | null) {
  language = next;
  messages = list;
  document.documentElement.lang = next;
}

/** Null when there is nothing to wait for. */
export function loadLanguage(): Promise<void> | null {
  // Safari forgets a cookie a week after a page set it, so each visit sets it again.
  const picked = pickedLanguage(document.cookie);
  if (picked) rememberLanguage(picked);

  document.documentElement.lang = language;
  if (language === 'en') return null;
  return import('./ru').then((module) => applyMessages('ru', module.ru));
}

/** English is always there, so it steps in when the other words cannot be loaded. */
export const fallBackToEnglish = () => applyMessages('en', null);

function rememberLanguage(next: Language) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${LANGUAGE_COOKIE}=${next}; Path=/; Max-Age=${YEAR_IN_SECONDS}; SameSite=Lax${secure}`;
}

/** Opens the same page again in the other language. */
export function switchLanguage(next: Language) {
  rememberLanguage(next);
  const url = new URL(window.location.href);
  if (url.searchParams.has('lang')) {
    url.searchParams.delete('lang');
    window.location.replace(url);
  } else {
    window.location.reload();
  }
}

const withoutContext = (text: string) => text.split('##')[0]!;

/** Puts the values in place of the names in braces. */
export function fill(text: string, values?: Values): string {
  if (!values) return text;
  return text.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    String(values[name] ?? placeholder),
  );
}

export function t(text: string, values?: Values): string {
  const translated = messages?.[text];
  return fill(typeof translated === 'string' ? translated : withoutContext(text), values);
}

/** Marks words that `t` translates later. */
export const msg = <T extends string>(text: T): T => text;

function russianForm(count: number): 0 | 1 | 2 {
  const lastTwo = count % 100;
  const last = count % 10;
  if (last === 1 && lastTwo !== 11) return 0;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return 1;
  return 2;
}

/** Words that depend on a number. `{count}` in them becomes the number. */
export function plural(count: number, one: string, other: string, values?: Values): string {
  const forms = messages?.[other];
  const text = Array.isArray(forms)
    ? (forms as string[])[russianForm(count)]!
    : withoutContext(count === 1 ? one : other);
  return fill(text, { count: formatNumber(count), ...values });
}

/**
 * What to say about a failed request or action. The server and the browser explain
 * themselves in English, so other languages use the fallback for words they don't know.
 */
export function errorText(error: unknown, fallback: string): string {
  const message =
    typeof error === 'object' && error && 'message' in error && typeof error.message === 'string'
      ? error.message
      : '';
  if (!message) return fallback;
  if (!messages) return message;
  if (message in messages) return t(message);
  // The server puts its limits into some messages.
  const [number] = /\d+/.exec(message) ?? [];
  const general = number ? message.replace(number, '{count}') : message;
  return general in messages ? plural(Number(number), general, general) : fallback;
}

export const formatNumber = (value: number) => value.toLocaleString(locale());

export const formatDate = (date: Date | string, options: Intl.DateTimeFormatOptions) =>
  new Date(date).toLocaleDateString(locale(), options);

/** "December 2026" */
export const formatMonth = (date: Date | string) =>
  // Russian adds "г." for "year", which a title does not need.
  formatDate(date, { month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '');

export const formatTime = (date: Date) =>
  date.toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' });

/** English keeps the date style of the browser's own country. */
const locale = () => (language === 'en' ? undefined : language);
