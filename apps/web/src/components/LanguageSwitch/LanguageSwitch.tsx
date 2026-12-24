import type { Language } from '@aquarium/aquarium-engine/language';
import { currentLanguage, switchLanguage } from '../../i18n';
import { LANGUAGE_NAMES, otherLanguageFont } from './languageNames';

/** Offers the language that is not in use. */
export function LanguageSwitch({ className }: { className?: string }) {
  const other: Language = currentLanguage() === 'ru' ? 'en' : 'ru';
  return (
    <button
      type="button"
      className={className}
      lang={other}
      style={otherLanguageFont(other)}
      onClick={() => switchLanguage(other)}
    >
      {LANGUAGE_NAMES[other]}
    </button>
  );
}
