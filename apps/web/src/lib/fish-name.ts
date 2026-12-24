import { t } from '../i18n';
export const FISH_NAME_MAX_LENGTH = 30;

/** The name someone typed, or a numbered one when they left the field empty. */
export function fishName(typed: string | undefined, existingFishCount: number): string {
  return typed?.trim() || t('Fish {number}', { number: existingFishCount + 1 });
}
