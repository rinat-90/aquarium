import type { AquariumCustomization } from '../features/aquarium-customization/types';
import type { FishCreation } from '../components/FishDrawing/FishDrawingCanvas';
import { apiFetch, ApiError } from './api-client';
import { imageToBlob } from './create-fish';
import { fishName } from './fish-name';
import { rememberArtist } from './recent-artists';
import type { VisibleFish } from './mapApiFish';

export type GuestAquarium = {
  id: string;
  name: string;
  appearance: Partial<AquariumCustomization> | null;
  eveningMode: boolean;
  /** The person holding the phone owns this aquarium. */
  isOwner: boolean;
  fish: VisibleFish[];
};

/** The address in the code that guests scan. */
export const guestLink = (code: string) =>
  `${window.location.origin}/join/${encodeURIComponent(code)}`;

/** The owner turned guests off, or the code was never valid. */
export const isClosedToGuests = (error: unknown) =>
  error instanceof ApiError && error.status === 404;

const as = (code: string) => ({ Authorization: `Bearer ${code}` });

export const guestApi = {
  aquarium: (code: string) => apiFetch<GuestAquarium>('/api/guest/aquarium', { headers: as(code) }),

  texture: async (code: string, fishId: string): Promise<Blob> => {
    const response = await fetch(`/api/guest/fish/${encodeURIComponent(fishId)}/texture`, {
      headers: as(code),
    });
    if (!response.ok) throw new Error(`Failed to load fish texture (${response.status})`);
    return response.blob();
  },

  /** Returns the name the fish got. */
  addFish: async (
    code: string,
    creation: Extract<FishCreation, { type: 'drawn' }>,
    existingFishCount: number,
  ): Promise<string> => {
    const name = fishName(creation.name, existingFishCount);
    const form = new FormData();
    form.append('name', name);
    const artist = creation.artist?.trim();
    rememberArtist(artist);
    if (artist) form.append('artist', artist);
    form.append('size', String(creation.size));
    if (creation.headDirection) form.append('headDirection', creation.headDirection);
    // Last: the server reads the fields that come before the file.
    form.append('texture', await imageToBlob(creation.image), 'fish.png');

    await apiFetch('/api/guest/fish', { method: 'POST', headers: as(code), body: form });
    return name;
  },
};
