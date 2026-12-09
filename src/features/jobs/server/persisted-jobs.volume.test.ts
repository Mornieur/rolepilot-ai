import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Above PostgREST's 1,000-row cap a single select silently returned only the first page. */
const db = vi.hoisted(() => ({
  jobs: [] as Array<Record<string, unknown>>,
  filters: [] as string[],
}));
vi.mock('server-only', () => ({}));
vi.mock('@/features/profiles/server/supabase', () => ({
  getSupabaseServerClient: () => ({
    from: () => {
      let visible: (job: Record<string, unknown>) => boolean = () => true;
      const query = {
        select: () => query,
        or: (filter: string) => {
          db.filters.push(filter);
          const owner = filter.split('owner_profile_id.eq.')[1];
          visible = (job) => job.owner_profile_id === null || job.owner_profile_id === owner;
          return query;
        },
        is: () => {
          visible = (job) => job.owner_profile_id === null;
          return query;
        },
        eq: (column: string, value: unknown) => {
          const previous = visible;
          visible = (job) => previous(job) && job[column] === value;
          return query;
        },
        in: () => {
          throw new Error('id lists are not allowed in reads');
        },
        order: () => query,
        range: async (from: number, to: number) => {
          const rows = db.jobs.filter(visible);
          return { data: rows.slice(from, Math.min(to + 1, from + 1000)), error: null };
        },
      };
      return query;
    },
  }),
}));

import { listPersistedJobs, listPersistedJobsByCompany } from './persisted-jobs';

const profileA = '11111111-1111-4111-8111-111111111111';
const profileB = '22222222-2222-4222-8222-222222222222';
const row = (index: number, extra: Record<string, unknown> = {}) => ({
  id: `job-${String(index).padStart(5, '0')}`,
  provider: 'greenhouse',
  target_company_id: index % 2 ? 'company-1' : 'company-2',
  external_id: String(index),
  owner_profile_id: null,
  source_platform: null,
  title: `Role ${index}`,
  location: null,
  description_text: null,
  original_url: 'https://example.com',
  source_updated_at: null,
  language: null,
  departments: [],
  offices: [],
  first_seen_at: '2026-12-01T00:00:00Z',
  last_seen_at: '2026-12-01T00:00:00Z',
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  is_active: index % 3 !== 0,
  missing_successful_runs: 0,
  closed_at: null,
  ...extra,
});
const manual = (index: number, owner: string) =>
  row(index, {
    provider: 'manual',
    target_company_id: null,
    owner_profile_id: owner,
    source_platform: 'linkedin',
  });

describe('persisted jobs at volume', () => {
  beforeEach(() => {
    db.filters = [];
    db.jobs = [
      ...Array.from({ length: 2400 }, (_, index) => row(index)),
      ...Array.from({ length: 30 }, (_, index) => manual(5000 + index, profileA)),
      ...Array.from({ length: 20 }, (_, index) => manual(6000 + index, profileB)),
    ];
  });

  it('lists every visible job above 1,000, with the profile manual jobs only', async () => {
    const jobs = await listPersistedJobs({ profileId: profileA });
    expect(jobs).toHaveLength(2430);
    expect(jobs.filter((job) => job.provider === 'manual')).toHaveLength(30);
    expect(jobs.some((job) => job.ownerProfileId === profileB)).toBe(false);
  });

  it('lists only shared jobs without a profile', async () => {
    await expect(listPersistedJobs()).resolves.toHaveLength(2400);
  });

  it('gives collection the complete company history so known jobs are never re-inserted', async () => {
    await expect(listPersistedJobsByCompany('company-1', 'greenhouse')).resolves.toHaveLength(1200);
  });
});
