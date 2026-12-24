import { apiFetch } from './api-client';

export const adminApi = {
  /** Whether this account runs the site. */
  access: () => apiFetch<{ allowed: boolean }>('/api/admin/access'),
};
