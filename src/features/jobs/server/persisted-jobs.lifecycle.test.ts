import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { PersistedJob } from '@/types/domain';

type Update = { id: string; values: Record<string, unknown> };

const database = vi.hoisted(() => ({
  jobs: [] as PersistedJob[],
  updates: [] as Update[],
  inserts: 0,
  requests: [] as { kind: string; size: number }[],
  failOn: null as string | null,
}));

vi.mock('server-only', () => ({}));
vi.mock('@/features/profiles/server/supabase', () => ({
  getSupabaseServerClient: () => ({
    from: () => ({
      select: () => ({
        // listPersistedJobsByCompany filters by company and provider, then pages in id order.
        eq: () => ({
          eq: () => ({
            order: () => ({
              range: () =>
                Promise.resolve({
                  data: database.jobs.map((job) => ({
                    id: job.id,
                    provider: job.provider,
                    target_company_id: job.targetCompanyId,
                    external_id: job.externalId,
                    title: job.title,
                    location: job.location,
                    description_text: job.descriptionText,
                    original_url: job.originalUrl,
                    source_updated_at: job.sourceUpdatedAt,
                    language: job.language,
                    departments: job.departments,
                    offices: job.offices,
                    first_seen_at: job.firstSeenAt,
                    last_seen_at: job.lastSeenAt,
                    created_at: job.createdAt,
                    updated_at: job.updatedAt,
                    is_active: job.isActive,
                    missing_successful_runs: job.missingSuccessfulRuns,
                    closed_at: job.closedAt,
                  })),
                  error: null,
                }),
            }),
          }),
        }),
      }),
      update: (values: Record<string, unknown>) => ({
        in: async (_column: string, ids: string[]) => {
          database.requests.push({ kind: 'update', size: ids.length });
          if (database.failOn === 'update') return { error: { code: 'XX000' } };
          for (const id of ids) database.updates.push({ id, values });
          return { error: null };
        },
      }),
      upsert: async (rows: Record<string, unknown>[], options: { onConflict: string }) => {
        database.requests.push({ kind: 'upsert', size: rows.length });
        expect(options.onConflict).toBe('provider,target_company_id,external_id');
        for (const values of rows) {
          const job = database.jobs.find((item) => item.externalId === values.external_id);
          database.updates.push({ id: job?.id ?? 'missing', values });
        }
        return { error: null };
      },
      insert: (rows: Record<string, unknown>[]) => {
        database.requests.push({ kind: 'insert', size: rows.length });
        database.inserts += rows.length;
        // The stored rows come back from the insert, in no promised order.
        return {
          select: async () => ({
            data: rows.map((row) => ({ id: `new-${row.external_id}`, ...row })).reverse(),
            error: null,
          }),
        };
      },
    }),
  }),
}));

import { persistCollectedJobs } from './persisted-jobs';

const existingJob = (missingSuccessfulRuns = 0, isActive = true): PersistedJob => ({
  id: 'job-1',
  provider: 'greenhouse',
  targetCompanyId: 'company-1',
  externalId: 'external-1',
  title: 'Role',
  location: null,
  descriptionText: null,
  originalUrl: 'https://example.com/job',
  sourceUpdatedAt: null,
  language: null,
  departments: [],
  offices: [],
  firstSeenAt: '2026-08-01T00:00:00.000Z',
  lastSeenAt: '2026-08-02T00:00:00.000Z',
  createdAt: '2026-08-01T00:00:00.000Z',
  updatedAt: '2026-08-02T00:00:00.000Z',
  isActive,
  missingSuccessfulRuns,
  closedAt: isActive ? null : '2026-08-03T00:00:00.000Z',
});

const preview = {
  externalId: 'external-1',
  provider: 'greenhouse' as const,
  companyId: 'company-1',
  companyName: 'Company',
  title: 'Role',
  location: null,
  descriptionText: null,
  originalUrl: 'https://example.com/job',
  sourceUpdatedAt: null,
  language: null,
  departments: [],
  offices: [],
};

describe('persistCollectedJobs lifecycle persistence', () => {
  beforeEach(() => {
    database.jobs = [];
    database.updates = [];
    database.inserts = 0;
    database.requests = [];
    database.failOn = null;
  });

  it('keeps a seen active job active and resets its absence state', async () => {
    database.jobs = [existingJob(2)];

    const result = await persistCollectedJobs(
      'company-1',
      [preview],
      0,
      '2026-08-10T00:00:00.000Z',
    );

    expect(result).toMatchObject({ created: 0, unchanged: 1 });
    expect(database.inserts).toBe(0);
    expect(database.updates).toHaveLength(1);
    expect(database.updates[0]).toMatchObject({
      id: 'job-1',
      values: { is_active: true, missing_successful_runs: 0, closed_at: null },
    });
    expect(database.updates[0].values).toMatchObject({
      last_seen_at: expect.not.stringMatching(/^2026-08-02/),
    });
    expect(database.updates[0].values).not.toHaveProperty('first_seen_at');
  });

  it.each([
    ['title', { title: 'Senior Role' }, { title: 'Senior Role' }],
    [
      'description',
      { descriptionText: 'Updated description' },
      { description_text: 'Updated description' },
    ],
    ['location', { location: 'Remote' }, { location: 'Remote' }],
    [
      'departments',
      { departments: ['Engineering', 'Platform'] },
      { departments: ['Engineering', 'Platform'] },
    ],
    ['offices', { offices: ['Sao Paulo'] }, { offices: ['Sao Paulo'] }],
    [
      'source timestamp',
      { sourceUpdatedAt: '2026-08-11T00:00:00.000Z' },
      { source_updated_at: '2026-08-11T00:00:00.000Z' },
    ],
  ])('persists a material %s change as updated', async (_field, change, persistedChanges) => {
    database.jobs = [existingJob()];

    const result = await persistCollectedJobs(
      'company-1',
      [{ ...preview, ...change }],
      0,
      '2026-08-10T00:00:00.000Z',
    );

    expect(result).toMatchObject({ created: 0, updated: 1, unchanged: 0 });
    expect(database.inserts).toBe(0);
    expect(database.updates[0]).toMatchObject({
      id: 'job-1',
      values: { ...persistedChanges, first_seen_at: '2026-08-01T00:00:00.000Z' },
    });
  });

  it.each([
    [0, 1, true],
    [1, 2, true],
    [2, 3, false],
  ])(
    'records successful absence %i as count %i and active=%s',
    async (previousCount, expectedCount, isActive) => {
      database.jobs = [existingJob(previousCount)];

      await persistCollectedJobs('company-1', [], 0, '2026-08-10T00:00:00.000Z');

      expect(database.updates).toHaveLength(1);
      expect(database.updates[0]).toMatchObject({
        id: 'job-1',
        values: {
          missing_successful_runs: expectedCount,
          is_active: isActive,
        },
      });
      expect(database.updates[0].values.closed_at).toEqual(
        expectedCount === 3 ? expect.any(String) : null,
      );
    },
  );

  it('does not rewrite a closed job that is still absent', async () => {
    database.jobs = [existingJob(3, false)];

    const result = await persistCollectedJobs('company-1', [], 0, '2026-08-10T00:00:00.000Z');

    expect(result).toMatchObject({ created: 0, updated: 0, unchanged: 0 });
    expect(database.updates).toHaveLength(0);
  });

  it('only writes absence for active jobs when closed history is large', async () => {
    database.jobs = [
      ...Array.from({ length: 50 }, (_, index) => ({
        ...existingJob(3, false),
        id: `closed-${index}`,
        externalId: `closed-${index}`,
      })),
      { ...existingJob(1), id: 'open-1', externalId: 'open-1' },
    ];

    await persistCollectedJobs('company-1', [], 0, '2026-08-10T00:00:00.000Z');

    expect(database.updates).toEqual([
      expect.objectContaining({
        id: 'open-1',
        values: expect.objectContaining({ missing_successful_runs: 2 }),
      }),
    ]);
  });

  it('reactivates a closed job with the same source identity without inserting a duplicate', async () => {
    database.jobs = [existingJob(3, false)];

    const result = await persistCollectedJobs(
      'company-1',
      [preview],
      0,
      '2026-08-10T00:00:00.000Z',
    );

    expect(result).toMatchObject({ created: 0, unchanged: 1 });
    expect(database.inserts).toBe(0);
    expect(database.updates[0]).toMatchObject({
      id: 'job-1',
      values: { is_active: true, missing_successful_runs: 0, closed_at: null },
    });
    expect(database.updates[0].values).not.toHaveProperty('first_seen_at');
    expect(database.updates[0].values.last_seen_at).not.toBe('2026-08-02T00:00:00.000Z');
  });

  it('keeps a repeated unchanged collection idempotent and restores the active lifecycle state', async () => {
    database.jobs = [existingJob(0)];

    const result = await persistCollectedJobs(
      'company-1',
      [preview, preview],
      0,
      '2026-08-10T00:00:00.000Z',
    );

    expect(result).toMatchObject({ created: 0, unchanged: 1, skipped: 1 });
    expect(database.inserts).toBe(0);
    expect(database.updates).toHaveLength(1);
    expect(database.updates[0].values).toMatchObject({
      is_active: true,
      missing_successful_runs: 0,
      closed_at: null,
    });
  });

  it('does not advance absence or close jobs when the source response was incomplete', async () => {
    database.jobs = [existingJob(2)];

    await persistCollectedJobs('company-1', [], 1, '2026-08-10T00:00:00.000Z', {
      confirmAbsence: false,
    });

    expect(database.updates).toHaveLength(0);
  });

  it('rejects previews from another provider or company instead of mixing identities', async () => {
    await expect(
      persistCollectedJobs('company-1', [{ ...preview, provider: 'inhire' }], 0, 'now'),
    ).rejects.toThrow();
    await expect(
      persistCollectedJobs('company-1', [{ ...preview, companyId: 'company-2' }], 0, 'now'),
    ).rejects.toThrow();
    expect(database.inserts).toBe(0);
  });

  it('keeps InHire identity separate from a Greenhouse job with the same external id', async () => {
    database.jobs = [existingJob(0)];

    const result = await persistCollectedJobs(
      'company-1',
      [{ ...preview, provider: 'inhire' }],
      0,
      '2026-08-10T00:00:00.000Z',
      { provider: 'inhire' },
    );

    expect(result).toMatchObject({ created: 1 });
    expect(database.inserts).toBe(1);
  });

  it('writes a large board in batches instead of one request per job', async () => {
    const many = (prefix: string, count: number) =>
      Array.from({ length: count }, (_, index) => `${prefix}-${index}`);
    const stored = [...many('same', 120), ...many('changed', 60), ...many('gone', 70)];
    database.jobs = stored.map((id) => ({ ...existingJob(), id, externalId: id }));
    const incoming = [...many('same', 120), ...many('changed', 60), ...many('new', 110)].map(
      (externalId) => ({
        ...preview,
        externalId,
        title: externalId.startsWith('changed') ? 'Changed role' : preview.title,
      }),
    );

    const result = await persistCollectedJobs('company-1', incoming, 0, '2026-08-10T00:00:00.000Z');

    expect(result).toMatchObject({ created: 110, updated: 60, unchanged: 120 });
    // 3 unchanged + 2 changed + 2 absent + 3 new; inserts last.
    expect(database.requests.map((request) => request.kind)).toEqual([
      ...Array(3).fill('update'),
      ...Array(2).fill('upsert'),
      ...Array(2).fill('update'),
      ...Array(3).fill('insert'),
    ]);
    expect(Math.max(...database.requests.map((request) => request.size))).toBeLessThanOrEqual(50);
    expect(new Set(database.updates.map((update) => update.id))).toEqual(new Set(stored));
    expect(result.createdJobs).toHaveLength(110);
    expect(result.jobs.map((job) => job.externalId)).toEqual(incoming.map((job) => job.externalId));
    expect(result.jobs.find((job) => job.externalId === 'new-7')?.persistedJobId).toBe('new-new-7');
  });

  it('does not store new jobs when an earlier write fails, so their alerts are not lost', async () => {
    database.jobs = [existingJob()];
    database.failOn = 'update';

    await expect(
      persistCollectedJobs(
        'company-1',
        [{ ...preview, externalId: 'external-2' }, preview],
        0,
        '2026-08-10T00:00:00.000Z',
      ),
    ).rejects.toThrow();
    expect(database.inserts).toBe(0);
  });
});
