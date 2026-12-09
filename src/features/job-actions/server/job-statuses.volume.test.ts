import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Production regression (2026-12-08): with 763 jobs, `.in('job_id', ids)` built a ~30 KB URL
 * that the Supabase gateway rejected with HTTP 400, taking down the Caixa, Avaliar and the
 * matching diagnostics. The fake client below behaves like PostgREST: at most 1,000 rows per
 * response, and an `in` filter is a test failure.
 */
const db = vi.hoisted(() => ({
  rows: [] as Array<{ profile_id: string; job_id: string; status: string }>,
  requests: [] as Array<{ profileId?: string; from: number; to: number }>,
}));
vi.mock('server-only', () => ({}));
vi.mock('@/features/profiles/server/supabase', () => ({
  getSupabaseServerClient: () => ({
    from: () => {
      let profileId: string | undefined;
      const query = {
        select: () => query,
        eq: (column: string, value: string) => {
          if (column === 'profile_id') profileId = value;
          return query;
        },
        in: () => {
          throw new Error('id lists are not allowed in reads');
        },
        order: () => query,
        range: async (from: number, to: number) => {
          db.requests.push({ profileId, from, to });
          const mine = db.rows
            .filter((row) => row.profile_id === profileId)
            .sort((a, b) => a.job_id.localeCompare(b.job_id));
          return { data: mine.slice(from, Math.min(to + 1, from + 1000)), error: null };
        },
      };
      return query;
    },
  }),
}));

import {
  listStatusCountsByProfile,
  listStatusesForJobs,
  readProfileDecisions,
} from './job-statuses';

const profileA = '11111111-1111-4111-8111-111111111111';
const profileB = '22222222-2222-4222-8222-222222222222';
const jobId = (index: number) => `job-${String(index).padStart(5, '0')}`;

describe('job decisions at production volume', () => {
  beforeEach(() => {
    db.requests = [];
    // Profile A decided 1,300 of 1,500 jobs; profile B decided the same job ids differently.
    db.rows = [
      ...Array.from({ length: 1300 }, (_, index) => ({
        profile_id: profileA,
        job_id: jobId(index),
        status: index % 2 ? 'saved' : 'ignored',
      })),
      ...Array.from({ length: 1300 }, (_, index) => ({
        profile_id: profileB,
        job_id: jobId(index),
        status: 'rejected',
      })),
    ];
  });

  it('reads every decision of the profile, page by page, without an id list', async () => {
    const visible = Array.from({ length: 1500 }, (_, index) => jobId(index));
    const statuses = await listStatusesForJobs(profileA, visible);
    expect(Object.keys(statuses)).toHaveLength(1300);
    expect(statuses[jobId(1299)]).toBe('saved');
    expect(statuses[jobId(1400)]).toBeUndefined();
    expect(db.requests).toEqual([
      { profileId: profileA, from: 0, to: 999 },
      { profileId: profileA, from: 1000, to: 1999 },
    ]);
  });

  it('never returns another profile decisions', async () => {
    const statuses = await listStatusesForJobs(profileA, [jobId(0), jobId(1)]);
    expect(Object.values(statuses)).not.toContain('rejected');
    expect(db.requests.every((request) => request.profileId === profileA)).toBe(true);
  });

  it('keeps only the jobs asked for, joined in the server', async () => {
    const statuses = await listStatusesForJobs(profileA, [jobId(3)]);
    expect(statuses).toEqual({ [jobId(3)]: 'saved' });
  });

  it('reports an unknown stored decision instead of treating it as no decision', async () => {
    db.rows.push({ profile_id: profileA, job_id: 'job-x', status: 'archived' });
    const decisions = await readProfileDecisions(profileA, ['job-x', jobId(0)]);
    expect(decisions.statuses).toEqual({ [jobId(0)]: 'ignored' });
    expect([...decisions.unknownJobIds]).toEqual(['job-x']);
  });

  it('counts beyond 1,000 decisions and can restrict the count to active jobs', async () => {
    await expect(listStatusCountsByProfile(profileA)).resolves.toMatchObject({
      saved: 650,
      ignored: 650,
    });
    const active = new Set([jobId(0), jobId(1), jobId(2)]);
    await expect(listStatusCountsByProfile(profileA, undefined, active)).resolves.toMatchObject({
      saved: 1,
      ignored: 2,
    });
  });
});
