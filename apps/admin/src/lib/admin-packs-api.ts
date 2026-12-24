import type { Pack } from '@aquarium/aquarium-engine/packs';
import { apiFetch } from '@aquarium/web/src/lib/api-client';

export type AdminPack = Pack & {
  published: boolean;
  /** How many people have it. */
  owners: number;
};

export type PackDraft = Omit<AdminPack, 'id' | 'owners'>;

const address = (id: string) => `/api/admin/packs/${encodeURIComponent(id)}`;

/** For the owner of the site: what the packs are and which of them are in the shop. */
export const adminPacksApi = {
  list: () => apiFetch<AdminPack[]>('/api/admin/packs'),
  create: (draft: PackDraft) =>
    apiFetch<Pack>('/api/admin/packs', { method: 'POST', body: JSON.stringify(draft) }),
  change: (id: string, draft: Partial<PackDraft>) =>
    apiFetch<Pack>(address(id), { method: 'PATCH', body: JSON.stringify(draft) }),
  remove: (id: string) => apiFetch<void>(address(id), { method: 'DELETE' }),
};
