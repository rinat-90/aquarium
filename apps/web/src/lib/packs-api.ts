import { useCallback, useEffect, useState } from 'react';
import type { Pack, PackId } from '@aquarium/aquarium-engine/packs';
import { apiFetch } from './api-client';

export type PackAccess = {
  /** Whether this account sees packs at all. Without them everything is free. */
  open: boolean;
  owned: string[];
  /** What a grown-up has to show before getting the next pack. */
  proof: 'password' | 'sign-in' | 'nothing';
  /** Whether a pack is paid for. Until payments are set up, packs are given for nothing. */
  payments: boolean;
  /** The packs that were paid for, and whether their money can still go back. */
  paid: Record<string, 'refund' | 'too-late'>;
};

export const packsApi = {
  access: () => apiFetch<PackAccess>('/api/packs'),
  /** Answers with the payment page to open, or with null when the pack is there already. */
  get: (id: PackId, returnTo: string, password?: string) =>
    apiFetch<{ url: string | null }>(`/api/packs/${id}`, {
      method: 'POST',
      body: JSON.stringify({ returnTo, password }),
    }),
  finishCheckout: (sessionId: string) =>
    apiFetch<{ status: 'got' | 'waiting' | 'refunded' }>(
      `/api/packs/checkout/${encodeURIComponent(sessionId)}`,
      { method: 'POST' },
    ),
  giveBack: (id: PackId) => apiFetch<void>(`/api/packs/${id}`, { method: 'DELETE' }),
};

const NO_PACKS: PackAccess = {
  open: false,
  owned: [],
  proof: 'nothing',
  payments: false,
  paid: {},
};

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
