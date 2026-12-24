import { apiFetch } from '@aquarium/web/src/lib/api-client';
import { downloadTexture, type ApiFish } from '@aquarium/web/src/lib/aquarium-api';

type Person = { id: string; name: string | null; email: string };

export type Family = Person & {
  emailVerified: boolean;
  blockedAt: string | null;
  createdAt: string;
  /** When they last opened or changed an aquarium. */
  lastUsedAt: string | null;
  aquariumCount: number;
  fishCount: number;
};

export type Purchase = {
  id: string;
  packId: string;
  /** What was paid, in US cents, and the pack's name then. */
  amount: number;
  packName: string;
  createdAt: string;
  refundedAt: string | null;
  canRefund: boolean;
  user: Person;
};

export type FamilyDetails = Family & {
  /** Your own account, which cannot be blocked or deleted here. */
  isYou: boolean;
  signsInWith: string[];
  purchases: Purchase[];
};

type FishPicture = Omit<ApiFish, 'ownerId' | 'aquariumId' | 'updatedAt'>;
export type FamilyFish = FishPicture & { aquariumName: string | null };
export type SharedFish = FishPicture & { owner: Person & { blockedAt: string | null } };

/** A part of a list, and how long the whole list is. */
export type Part<Item> = { total: number; items: Item[] };

const family = (id: string) => `/api/admin/families/${encodeURIComponent(id)}`;
const fish = (id: string) => `/api/admin/fish/${encodeURIComponent(id)}`;
const post = (path: string, body?: object) =>
  apiFetch<void>(path, { method: 'POST', ...(body && { body: JSON.stringify(body) }) });

export const adminApi = {
  /** Whether this account runs the site. */
  access: () => apiFetch<{ allowed: boolean }>('/api/admin/access'),

  families: (search: string, skip: number) =>
    apiFetch<Part<Family>>('/api/admin/families', {
      method: 'POST',
      body: JSON.stringify({ search, skip }),
    }),
  family: (id: string) => apiFetch<FamilyDetails>(family(id)),
  familyFish: (id: string) => apiFetch<FamilyFish[]>(`${family(id)}/fish`),
  block: (id: string) => post(`${family(id)}/block`),
  unblock: (id: string) => post(`${family(id)}/unblock`),
  deleteFamily: (id: string, password: string) => post(`${family(id)}/delete`, { password }),

  sharedFish: (skip: number) => apiFetch<Part<SharedFish>>(`/api/admin/shared-fish?skip=${skip}`),
  getTexture: (id: string) => downloadTexture(`${fish(id)}/texture`),
  deleteFish: (id: string) => apiFetch<void>(fish(id), { method: 'DELETE' }),
  stopSharing: (id: string) => apiFetch<void>(`${fish(id)}/share`, { method: 'DELETE' }),

  purchases: (skip: number) => apiFetch<Part<Purchase>>(`/api/admin/purchases?skip=${skip}`),
  refund: (id: string) => post(`/api/admin/purchases/${encodeURIComponent(id)}/refund`),
};
