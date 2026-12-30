import { useCallback, useEffect, useState } from 'react';
import { packOf, type Pack, type PackThings } from '@aquarium/aquarium-engine/packs';
import { apiFetch } from './api-client';
import type { OtherSignIn } from './other-sign-ins';

export type PackAccess = {
  /** Whether this account sees packs at all. Without them everything is free. */
  open: boolean;
  /** The packs in the shop, and the ones this person has. */
  packs: Pack[];
  /** What is in packs that are not published yet, so it is not shown. */
  hidden: PackThings;
  owned: string[];
  /** What a grown-up has to show before getting the next pack. */
  proof: 'password' | 'sign-in' | 'nothing';
  /** Where this person can sign in without a password. */
  signIns: OtherSignIn[];
  /** Whether a pack is paid for. Until payments are set up, packs are given for nothing. */
  payments: boolean;
  /** The packs that were paid for, and whether their money can still go back. */
  paid: Record<string, 'refund' | 'too-late'>;
};

export const packsApi = {
  access: () => apiFetch<PackAccess>('/api/packs'),
  /** Answers with the payment page to open, or with null when the pack is there already. */
  get: (id: string, returnTo: string, password?: string) =>
    apiFetch<{ url: string | null }>(`/api/packs/${id}`, {
      method: 'POST',
      body: JSON.stringify({ returnTo, password }),
    }),
  finishCheckout: (sessionId: string) =>
    apiFetch<{ status: 'got' | 'waiting' | 'refunded' }>(
      `/api/packs/checkout/${encodeURIComponent(sessionId)}`,
      { method: 'POST' },
    ),
  giveBack: (id: string) => apiFetch<void>(`/api/packs/${id}`, { method: 'DELETE' }),
};

const NO_PACKS: PackAccess = {
  open: false,
  packs: [],
  hidden: { themes: [], species: [], decorations: [] },
  owned: [],
  proof: 'nothing',
  signIns: [],
  payments: false,
  paid: {},
};

/** Which packs this person has. Until the server answers, nothing is shown as locked. */
export function usePacks() {
  const [access, setAccess] = useState(NO_PACKS);

  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading');

  const refresh = useCallback(async () => {
    try {
      // During an update, a server of the version before may answer without the packs.
      setAccess({ ...NO_PACKS, ...(await packsApi.access()) });
      setStatus('loaded');
    } catch (error) {
      setStatus('failed');
      throw error;
    }
  }, []);

  useEffect(() => {
    // The server checks again when something is saved, so the page works without this.
    refresh().catch((error: unknown) => console.warn('Could not load the packs:', error));
  }, [refresh]);

  return { ...access, status, refresh };
}

export type Packs = ReturnType<typeof usePacks>;

type Access = Pick<PackAccess, 'packs' | 'hidden' | 'owned'>;

/** The pack that has to be got first, if there is one. */
export function lockedPack(
  access: Access | undefined,
  kind: keyof PackThings,
  id: string,
): Pack | undefined {
  const pack = access && packOf(access.packs, kind, id);
  return pack && !access.owned.includes(pack.id) ? pack : undefined;
}

/** Whether something waits in a pack that is not published. */
export const isHeldBack = (access: Access | undefined, kind: keyof PackThings, id: string) =>
  access !== undefined && (access.hidden[kind] as readonly string[]).includes(id);

/** Its first theme. A pack of only animals or decorations gets the look of a new aquarium. */
export const packPicture = (pack: PackThings, size: 'themes' | 'scenes' = 'themes') =>
  `/${size}/${pack.themes[0] ?? 'sunken-ship'}.webp`;

export const formatPrice = (cents: number) => `$${(cents / 100).toFixed(2)}`;
