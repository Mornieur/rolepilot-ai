import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, unknown>;
const db = vi.hoisted(() => ({
  rows: [] as Row[],
  insertError: null as null | { code: string },
  filters: [] as [string, unknown][],
}));

vi.mock('server-only', () => ({}));
vi.mock('@/features/profiles/server/supabase', () => ({
  getSupabaseServerClient: () => ({
    from: () => {
      const filters: [string, unknown][] = [];
      const matches = () => db.rows.filter((row) => filters.every(([k, v]) => row[k] === v));
      const chain = {
        select: () => chain,
        eq: (column: string, value: unknown) => {
          filters.push([column, value]);
          db.filters.push([column, value]);
          return chain;
        },
        maybeSingle: async () => ({ data: matches()[0] ?? null, error: null }),
        single: async () => ({ data: matches()[0] ?? null, error: null }),
        update: (values: Row) => ({
          eq: (column: string, value: unknown) => {
            filters.push([column, value]);
            return {
              eq: (c2: string, v2: unknown) => {
                filters.push([c2, v2]);
                for (const row of matches()) Object.assign(row, values);
                return {
                  select: () => ({ single: async () => ({ data: matches()[0], error: null }) }),
                };
              },
            };
          },
        }),
        insert: (values: Row) => ({
          select: () => ({
            single: async () => {
              if (db.insertError) {
                const error = db.insertError;
                db.insertError = null;
                return { data: null, error };
              }
              const row = {
                id: `job-${db.rows.length + 1}`,
                created_at: 'now',
                updated_at: 'now',
                ...values,
              };
              db.rows.push(row);
              return { data: row, error: null };
            },
          }),
        }),
      };
      return chain;
    },
  }),
}));

import { manualJobInputSchema } from '@/features/manual-jobs/schema';
import { saveManualJob } from './manual-jobs';

const profileA = '11111111-1111-4111-8111-111111111111';
const profileB = '22222222-2222-4222-8222-222222222222';
const input = (overrides: Record<string, string> = {}) =>
  manualJobInputSchema.parse({
    profileId: profileA,
    url: 'https://www.linkedin.com/jobs/view/4123456789/?trk=x',
    title: 'Desenvolvedora Front-end',
    companyName: 'Acme',
    location: 'Brasil',
    workModel: 'Remote',
    description: 'React, TypeScript e testes automatizados em produto web.',
    ...overrides,
  });

describe('saveManualJob', () => {
  beforeEach(() => {
    db.rows = [];
    db.insertError = null;
    db.filters = [];
  });

  it('creates a profile-owned manual job without a monitored company', async () => {
    const result = await saveManualJob(input());
    expect(result.status).toBe('created');
    expect(db.rows[0]).toMatchObject({
      provider: 'manual',
      owner_profile_id: profileA,
      source_platform: 'linkedin',
      external_id: '4123456789',
      target_company_id: null,
      company_name: 'Acme',
      original_url: 'https://www.linkedin.com/jobs/view/4123456789/',
      offices: ['Remote'],
      is_active: true,
    });
    expect(result.job).toMatchObject({
      provider: 'manual',
      ownerProfileId: profileA,
      targetCompanyId: null,
      sourcePlatform: 'linkedin',
      companyName: 'Acme',
    });
  });

  it('updates the same row when the same link is resubmitted for the same profile', async () => {
    await saveManualJob(input());
    const second = await saveManualJob(
      input({
        url: 'https://br.linkedin.com/jobs/view/front-end-4123456789',
        title: 'Front-end Sênior',
      }),
    );
    expect(second.status).toBe('updated');
    expect(db.rows).toHaveLength(1);
    expect(db.rows[0]).toMatchObject({ title: 'Front-end Sênior' });
  });

  it('keeps the same link separate for another profile', async () => {
    await saveManualJob(input());
    const other = await saveManualJob(input({ profileId: profileB }));
    expect(other.status).toBe('created');
    expect(db.rows.map((row) => row.owner_profile_id)).toEqual([profileA, profileB]);
  });

  it('resolves a concurrent duplicate insert to an update', async () => {
    db.rows.push({
      id: 'job-raced',
      provider: 'manual',
      owner_profile_id: profileA,
      source_platform: 'linkedin',
      external_id: '4123456789',
      target_company_id: null,
      company_name: 'Old',
      title: 'Old',
      original_url: 'https://www.linkedin.com/jobs/view/4123456789/',
      first_seen_at: 'then',
      last_seen_at: 'then',
      created_at: 'then',
      updated_at: 'then',
    });
    // The first lookup misses (simulated race), the insert conflicts, the retry finds the row.
    const original = db.rows.pop()!;
    db.insertError = { code: '23505' };
    const pending = saveManualJob(input());
    db.rows.push(original);
    await expect(pending).resolves.toMatchObject({ status: 'updated' });
  });
});
