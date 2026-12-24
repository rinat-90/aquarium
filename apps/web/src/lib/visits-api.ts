import { apiFetch } from './api-client';

export type VisitReport = {
  /** The first day that was counted, or null before the first visit. */
  since: string | null;
  sources: { source: string; visits: number; fish: number; accounts: number }[];
  perDay: { day: string; visits: number }[];
  printed: number;
  shared: number;
};

export const visitsApi = {
  /** Whether this account may see the numbers. */
  access: () => apiFetch<{ allowed: boolean }>('/api/visits/access'),
  report: (days: number) => apiFetch<VisitReport>(`/api/visits?days=${days}`),
};
