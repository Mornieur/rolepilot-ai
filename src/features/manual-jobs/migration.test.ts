import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  resolve(process.cwd(), 'supabase/migrations/202612070001_job_sources_and_manual_jobs.sql'),
  'utf8',
).replace(/\s+/g, ' ');

describe('job sources and manual jobs migration', () => {
  it('accepts InHire as a monitored and collected source without Lever jobs', () => {
    expect(migration).toContain("provider in ('greenhouse', 'inhire', 'lever')");
    expect(migration).toContain("provider in ('greenhouse', 'inhire', 'manual')");
  });

  it('ties every manual job to one profile and keeps collected jobs shared', () => {
    expect(migration).toContain(
      'owner_profile_id uuid references public.candidate_profiles(id) on delete cascade',
    );
    expect(migration).toMatch(
      /provider = 'manual' and target_company_id is null and owner_profile_id is not null/,
    );
    expect(migration).toMatch(
      /provider <> 'manual' and target_company_id is not null and owner_profile_id is null/,
    );
  });

  it('deduplicates manual jobs per profile and source identity', () => {
    expect(migration).toContain(
      "create unique index jobs_manual_identity_idx on public.jobs (owner_profile_id, source_platform, external_id) where provider = 'manual'",
    );
  });

  it('replaces the open job read policy with owner-scoped visibility', () => {
    expect(migration).toContain('drop policy jobs_select_authenticated on public.jobs');
    expect(migration).toMatch(
      /jobs_select_visible on public\.jobs for select to authenticated using \( owner_profile_id is null or public\.is_app_admin\(\) or exists \( select 1 from public\.candidate_profiles p where p\.id = owner_profile_id and p\.user_id = auth\.uid\(\) \) \)/,
    );
  });
});
