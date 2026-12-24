import { useCallback, useEffect, useState } from 'react';
import type { Pack, PackId } from '@aquarium/aquarium-engine/packs';
import { apiFetch } from './api-client';

export type PackAccess = {
  /** Whether this account sees packs at all. Without them everything is free. */
  open: boolean;
  owned: string[];
  /** What a grown-up has to show before getting the next pack. */
  proof: 'password' | 'sign-in' | 'nothing';
};

export const packsApi = {
  access: () => apiFetch<PackAccess>('/api/packs'),
  get: (id: PackId, password?: string) =>
    apiFetch<void>(`/api/packs/${id}`, { method: 'POST', body: JSON.stringify({ password }) }),
  giveBack: (id: PackId) => apiFetch<void>(`/api/packs/${id}`, { method: 'DELETE' }),
};

const NO_PACKS: PackAccess = { open: false, owned: [], proof: 'nothing' };

/** Which packs this person has. Until the server answers, nothing is shown as locked. */
export function usePacks() {
  const [access, setAccess] = useState(NO_PACKS);

  const refresh = useCallback(async () => setAccess(await packsApi.access()), []);

  useEffect(() => {
    // The server checks again when something is saved, so the page works without this.
    refresh().catch((error: unknown) => console.warn('Could not load the packs:', error));
  }, [refresh]);

  const isLocked = (pack: Pack | undefined): pack is Pack =>
    access.open && pack !== undefined && !access.owned.includes(pack.id);

  return { ...access, isLocked, refresh };
}

export type Packs = ReturnType<typeof usePacks>;

export const formatPrice = (cents: number) => `$${(cents / 100).toFixed(2)}`;
