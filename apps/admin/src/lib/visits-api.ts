import { apiFetch } from '@aquarium/web/src/lib/api-client';

export type VisitReport = {
  /** The first day that was counted, or null before the first visit. */
  since: string | null;
  sources: { source: string; visits: number; fish: number; accounts: number }[];
  perDay: { day: string; visits: number }[];
  printed: number;
  shared: number;
};

export const visitsApi = {
  report: (days: number) => apiFetch<VisitReport>(`/api/admin/visitors?days=${days}`),
};
