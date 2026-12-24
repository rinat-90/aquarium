import type { ApiFish } from './aquarium-api';
import { currentLanguage } from '../i18n';
import { apiFetch, ApiError } from './api-client';

/** What a stranger with the link gets to know about a fish. */
export type SharedFish = Pick<
  ApiFish,
  | 'name'
  | 'species'
  | 'bodyColor'
  | 'finColor'
  | 'paintKey'
  | 'size'
  | 'headDirection'
  | 'createdAt'
>;

/**
 * Messengers don't say who will read the preview, so its words are in the language of the
 * person who shares. The page itself opens in the reader's own language.
 */
export const shareLink = (code: string) =>
  `${window.location.origin}/f/${encodeURIComponent(code)}${currentLanguage() === 'en' ? '' : `?preview=${currentLanguage()}`}`;

/** The owner stopped sharing, or the link was never complete. */
export const isNotShared = (error: unknown) =>
  error instanceof ApiError && (error.status === 404 || error.status === 400);

export const shareApi = {
  /** The picture is what messengers show next to the link. */
  start: (fishId: string, picture: Blob) => {
    const form = new FormData();
    form.append('picture', picture, 'fish.jpg');
    return apiFetch<{ shareCode: string }>(`/fish/${encodeURIComponent(fishId)}/share`, {
      method: 'POST',
      body: form,
    });
  },

  stop: (fishId: string) =>
    apiFetch<void>(`/fish/${encodeURIComponent(fishId)}/share`, { method: 'DELETE' }),

  fish: (code: string) => apiFetch<SharedFish>(`/api/shared/${encodeURIComponent(code)}`),

  texture: async (code: string): Promise<Blob> => {
    const response = await fetch(`/api/shared/${encodeURIComponent(code)}/texture`);
    if (!response.ok) throw new Error(`Failed to load fish texture (${response.status})`);
    return response.blob();
  },
};
