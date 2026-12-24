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
      let endsWith: [string, string] | null = null;
      const matches = () =>
        db.rows.filter(
          (row) =>
            filters.every(([k, v]) => row[k] === v) &&
            (!endsWith || String(row[endsWith[0]]).endsWith(endsWith[1])),
        );
      const chain = {
        select: () => chain,
        eq: (column: string, value: unknown) => {
          filters.push([column, value]);
          db.filters.push([column, value]);
          return chain;
        },
        ilike: (column: string, pattern: string) => {
          endsWith = [column, pattern.replace(/^%/, '')];
          return chain;
        },
        limit: () => chain,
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
    postUrl: '',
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

  describe('LinkedIn posts', () => {
    const post = 'https://www.linkedin.com/posts/acme_vaga-activity-7123456789012345678-AbCd';
    const postUrl = 'https://www.linkedin.com/feed/update/urn:li:activity:7123456789012345678/';
    const official = 'https://acme.example.test/vagas/front-end';

    it('saves a post alone and turns the same row into the official ad later', async () => {
      const first = await saveManualJob(input({ url: '', postUrl: post }));
      expect(db.rows[0]).toMatchObject({
        source_platform: 'linkedin',
        external_id: 'post:activity:7123456789012345678',
        original_url: postUrl,
      });
      const second = await saveManualJob(input({ url: official, postUrl }));
      expect(second.status).toBe('updated');
      expect(second.job.id).toBe(first.job.id);
      expect(db.rows).toHaveLength(1);
      expect(db.rows[0]).toMatchObject({
        source_platform: 'other',
        external_id: official,
        original_url: official,
      });
      expect(String(db.rows[0].description_text).endsWith(postUrl)).toBe(true);
    });

    it('does not replace the official ad when only its post is sent again', async () => {
      await saveManualJob(input({ url: official, postUrl: post }));
      const again = await saveManualJob(input({ url: post, title: 'Título do post' }));
      expect(again.status).toBe('updated');
      expect(db.rows).toHaveLength(1);
      expect(db.rows[0]).toMatchObject({
        original_url: official,
        title: 'Desenvolvedora Front-end',
      });
    });

    it('never matches a post saved by another profile', async () => {
      await saveManualJob(input({ url: '', postUrl: post }));
      const other = await saveManualJob(input({ url: '', postUrl: post, profileId: profileB }));
      expect(other.status).toBe('created');
      expect(db.rows).toHaveLength(2);
    });
  });

  it('points to the collected job instead of duplicating an ad RolePilot already reads', async () => {
    await saveManualJob(input());
    Object.assign(db.rows[0], {
      id: 'shared',
      provider: 'greenhouse',
      external_id: '8935856002',
      owner_profile_id: null,
      source_platform: null,
      company_name: null,
      target_company_id: profileB,
    });
    const result = await saveManualJob(
      input({ url: 'https://www.brex.com/careers/8935856002?gh_jid=8935856002' }),
    );
    expect(result).toMatchObject({ status: 'monitored', job: { id: 'shared' } });
    expect(db.rows).toHaveLength(1);
  });
});
