import { apiFetch } from './api-client';
import type { FishSpeciesId } from '../config/fishSpecies';
import type { AquariumCustomization } from '../features/aquarium-customization/types';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

type FishSpecies = FishSpeciesId | 'drawn';

export type ApiFish = {
  id: string;
  name: string;
  species: FishSpecies;
  bodyColor: string;
  finColor: string;
  paintKey: string | null;
  size: number;
  headDirection: 'left' | 'right' | null;
  /** Drawn by someone who scanned the guest code. */
  fromGuest: boolean;
  /** Who made it. Null when nobody said. */
  artist: string | null;
  /** Feedings that made it grow, and when the last one was. */
  meals: number;
  lastMealAt: string | null;
  /** Opens the public page of this fish. Null while it is not shared. */
  shareCode: string | null;
  ownerId: string;
  /** Null for a fish that is only in the album. */
  aquariumId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ApiAquarium = {
  id: string;
  name: string;
  ownerId: string;
  themeId: string | null;
  appearance: Partial<AquariumCustomization> | null;
  isDefault: boolean;
  /** Opens this aquarium to guests. Null while guests are not allowed. */
  guestCode: string | null;
  /** Dim light and slow fish on every screen. */
  eveningMode: boolean;
  /** Water sounds on the TV. */
  tvSound: boolean;
  /** When the owner last opened or changed it, on any device. */
  lastUsedAt: string | null;
  createdAt: string;
  updatedAt: string;
  fish: ApiFish[];
};

export type AquariumAmbience = Partial<Pick<ApiAquarium, 'eveningMode' | 'tvSound'>>;

export type CreateFishInput = {
  name: string;
  species: FishSpecies;
  bodyColor: string;
  finColor: string;
  size: number;
  aquariumId?: string;
  artist?: string;
  headDirection?: 'left' | 'right';
};

export type UpdateFishInput = Partial<{
  name: string;
  bodyColor: string;
  finColor: string;
  size: number;
  aquariumId: string | null;
  artist: string | null;
  headDirection: 'left' | 'right';
}>;

// Aquarium API
export const aquariumApi = {
  list: () => apiFetch<ApiAquarium[]>('/aquariums'),

  get: (id: string) => apiFetch<ApiAquarium>(`/aquariums/${encodeURIComponent(id)}`),

  create: (name: string) =>
    apiFetch<ApiAquarium>('/aquariums', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),

  /** Puts this aquarium first on the dashboard. */
  markOpened: (id: string) =>
    apiFetch<void>(`/aquariums/${encodeURIComponent(id)}/opened`, { method: 'POST' }),

  update: (id: string, name: string) =>
    apiFetch<ApiAquarium>(`/aquariums/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    }),

  /** Reaches the TV and every other open screen at once. */
  setAmbience: (id: string, changes: AquariumAmbience) =>
    apiFetch<ApiAquarium>(`/aquariums/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(changes),
    }),

  // Safely delete an aquarium.
  // If it contains fish, provide a destination aquarium.
  remove: (id: string, destinationAquariumId?: string) => {
    return apiFetch<void>(`/aquariums/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      ...(destinationAquariumId
        ? {
            body: JSON.stringify({
              destinationAquariumId,
            }),
          }
        : {}),
    });
  },

  setGuests: (id: string, open: boolean) =>
    apiFetch<{ guestCode: string | null }>(`/aquariums/${encodeURIComponent(id)}/guests`, {
      method: 'PUT',
      body: JSON.stringify({ open }),
    }),

  // Move all fish to the album, keeping the aquarium and TV broadcast.
  releaseAllFish: (id: string) =>
    apiFetch<void>(`/aquariums/${encodeURIComponent(id)}/fish`, {
      method: 'DELETE',
    }),

  // Permanently delete the aquarium. Its fish move to the album.
  deletePermanently: (id: string) =>
    apiFetch<void>(`/aquariums/${encodeURIComponent(id)}/permanent`, {
      method: 'DELETE',
    }),
};

async function downloadTexture(path: string): Promise<Blob> {
  const response = await fetch(`${API_URL}${path}`, { credentials: 'include' });

  if (!response.ok) {
    throw new Error(`Failed to load fish texture (${response.status})`);
  }

  return response.blob();
}

// Fish API
export const fishApi = {
  list: () => apiFetch<ApiFish[]>('/fish'),

  get: (id: string) => apiFetch<ApiFish>(`/fish/${encodeURIComponent(id)}`),

  create: (data: CreateFishInput) =>
    apiFetch<ApiFish>('/fish', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: UpdateFishInput) =>
    apiFetch<ApiFish>(`/fish/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  /** The fish leaves its aquarium. The album still has it. */
  moveToAlbum: (id: string) => fishApi.update(id, { aquariumId: null }),

  /** Delete a fish and its drawing for good. */
  deletePermanently: (id: string) =>
    apiFetch<void>(`/fish/${encodeURIComponent(id)}/permanent`, {
      method: 'DELETE',
    }),

  uploadTexture: (id: string, image: Blob) => {
    const formData = new FormData();

    formData.append('texture', image, 'fish.png');

    return apiFetch<ApiFish>(`/fish/${encodeURIComponent(id)}/texture`, {
      method: 'POST',
      body: formData,
    });
  },

  /** Same width and height as the original, in a lighter format. */
  getTexture: (id: string) =>
    downloadTexture(`/fish/${encodeURIComponent(id)}/texture?size=display`),

  /** For a fish shown small, such as on a card. */
  getSmallTexture: (id: string) =>
    downloadTexture(`/fish/${encodeURIComponent(id)}/texture?size=small`),
};
