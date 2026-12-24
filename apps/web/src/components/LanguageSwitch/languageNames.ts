import type { Language } from '@aquarium/aquarium-engine/language';
import { currentLanguage } from '../../i18n';

/** Each language is named in itself, for people who cannot read the other one. */
export const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', ru: 'Русский' };

/** One word in other letters is no reason to download their font. */
export const otherLanguageFont = (language: Language) =>
  language === currentLanguage() ? undefined : { fontFamily: 'system-ui, sans-serif' };
