/** The inbox filters live in the address, so going back or reloading keeps them. */
export type InboxFilters = { status: string; minimumScore: number; company: string };

/** 70 and 80 are where "Boa" and "Excelente" start (priorityForScore). */
export const minimumScores = [70, 80, 90];
const statuses = ['actionable', 'new', 'saved', 'applied', 'ignored', 'rejected', 'all'];
export const defaultInboxFilters: InboxFilters = {
  status: 'actionable',
  minimumScore: 0,
  company: 'all',
};

export function readInboxFilters(params: { get(name: string): string | null } | null) {
  const status = params?.get('status') ?? '';
  const minimumScore = Number(params?.get('nota'));
  return {
    status: statuses.includes(status) ? status : defaultInboxFilters.status,
    minimumScore: minimumScores.includes(minimumScore) ? minimumScore : 0,
    company: params?.get('empresa')?.slice(0, 200) || defaultInboxFilters.company,
  };
}

/** Query of a page that keeps the filters; the default ones are left out. */
export function inboxQuery(profileId: string, filters: InboxFilters) {
  const params = new URLSearchParams({ profileId });
  if (filters.status !== defaultInboxFilters.status) params.set('status', filters.status);
  if (filters.minimumScore) params.set('nota', String(filters.minimumScore));
  if (filters.company !== defaultInboxFilters.company) params.set('empresa', filters.company);
  return params.toString();
}
