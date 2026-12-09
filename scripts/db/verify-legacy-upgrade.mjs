// Proves migrations on top of data created with an older schema, one scenario at a time.
// Local only: resets the disposable local Supabase database, never a remote project.
// For each scenario:
//   1. reset the local DB up to the scenario's base migration version
//   2. insert the data the old app would have created
//   3. apply the pending migrations and run the scenario's pgTAP tests
// Finally the local DB is reset back to the full migration chain plus seed.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const projectId = /"project_id"\s*:\s*"([^"]+)"/.exec(
  readFileSync(new URL('../../supabase/config.jsonc', import.meta.url), 'utf8'),
)?.[1];
if (!projectId) throw new Error('project_id not found in supabase/config.jsonc');
const dbContainer = `supabase_db_${projectId}`;
const run = (command, input) =>
  execSync(command, { stdio: input ? ['pipe', 'inherit', 'inherit'] : 'inherit', input });

const scenarios = [
  {
    name: 'pre-E1 (up to 202608180001): Greenhouse job and decision',
    baseVersion: '202608180001',
    testsDir: 'supabase/upgrade-tests/pre-e1',
    data: `
insert into auth.users (id, email) values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'legacy@rolepilot.test');
insert into public.app_users (user_id, role) values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'user');
insert into public.candidate_profiles (id, user_id, name)
  values ('5eeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'Legacy');
insert into public.target_companies (id, name, provider, board_identifier)
  values ('6eeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'Legacy Co', 'greenhouse', 'legacy-upgrade');
insert into public.jobs (id, provider, target_company_id, external_id, title, original_url)
  values ('7eeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'greenhouse', '6eeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
          'legacy-gh-upgrade', 'Legacy role', 'https://job-boards.greenhouse.io/legacy/jobs/1');
insert into public.job_user_statuses (profile_id, job_id, status)
  values ('5eeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', '7eeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'saved');
`,
  },
  {
    name: 'pre-E4 (up to 202612090001): decisions that become applications',
    baseVersion: '202612090001',
    testsDir: 'supabase/upgrade-tests/pre-e4',
    data: `
insert into auth.users (id, email) values ('effffff1-ffff-4fff-8fff-ffffffffffff', 'pre-e4@rolepilot.test');
insert into public.app_users (user_id, role) values ('effffff1-ffff-4fff-8fff-ffffffffffff', 'user');
insert into public.candidate_profiles (id, user_id, name)
  values ('5ffffff1-ffff-4fff-8fff-ffffffffffff', 'effffff1-ffff-4fff-8fff-ffffffffffff', 'Pre E4');
insert into public.target_companies (id, name, provider, board_identifier)
  values ('6ffffff1-ffff-4fff-8fff-ffffffffffff', 'Pre E4 Co', 'greenhouse', 'pre-e4-upgrade');
insert into public.jobs (id, provider, target_company_id, external_id, title, original_url) values
  ('7ffffff1-ffff-4fff-8fff-ffffffffffff', 'greenhouse', '6ffffff1-ffff-4fff-8fff-ffffffffffff',
   'pre-e4-1', 'Applied shared', 'https://job-boards.greenhouse.io/pree4/jobs/1'),
  ('7ffffff3-ffff-4fff-8fff-ffffffffffff', 'greenhouse', '6ffffff1-ffff-4fff-8fff-ffffffffffff',
   'pre-e4-3', 'Rejected shared', 'https://job-boards.greenhouse.io/pree4/jobs/3'),
  ('7ffffff4-ffff-4fff-8fff-ffffffffffff', 'greenhouse', '6ffffff1-ffff-4fff-8fff-ffffffffffff',
   'pre-e4-4', 'Saved shared', 'https://job-boards.greenhouse.io/pree4/jobs/4');
insert into public.jobs (id, provider, owner_profile_id, company_name, source_platform, external_id, title, original_url)
  values ('7ffffff2-ffff-4fff-8fff-ffffffffffff', 'manual', '5ffffff1-ffff-4fff-8fff-ffffffffffff', 'Acme', 'linkedin',
          '4300000001', 'Applied manual', 'https://www.linkedin.com/jobs/view/4300000001/');
insert into public.job_user_statuses (profile_id, job_id, status, notes) values
  ('5ffffff1-ffff-4fff-8fff-ffffffffffff', '7ffffff1-ffff-4fff-8fff-ffffffffffff', 'applied', 'nota da candidatura'),
  ('5ffffff1-ffff-4fff-8fff-ffffffffffff', '7ffffff2-ffff-4fff-8fff-ffffffffffff', 'applied', 'nota manual'),
  ('5ffffff1-ffff-4fff-8fff-ffffffffffff', '7ffffff3-ffff-4fff-8fff-ffffffffffff', 'rejected', 'sem interesse'),
  ('5ffffff1-ffff-4fff-8fff-ffffffffffff', '7ffffff4-ffff-4fff-8fff-ffffffffffff', 'saved', null);
`,
  },
  {
    name: 'pre-E5 (up to 202612100001): notifications that predate per-user Telegram',
    baseVersion: '202612100001',
    testsDir: 'supabase/upgrade-tests/pre-e5',
    data: `
insert into auth.users (id, email) values ('ab500001-0000-4000-8000-000000000001', 'pre-e5@rolepilot.test');
insert into public.app_users (user_id, role) values ('ab500001-0000-4000-8000-000000000001', 'user');
insert into public.candidate_profiles (id, user_id, name)
  values ('ab500002-0000-4000-8000-000000000001', 'ab500001-0000-4000-8000-000000000001', 'Pre E5');
insert into public.target_companies (id, name, provider, board_identifier)
  values ('ab500003-0000-4000-8000-000000000001', 'Pre E5 Co', 'greenhouse', 'pre-e5-upgrade');
insert into public.jobs (id, provider, target_company_id, external_id, title, original_url) values
  ('ab500004-0000-4000-8000-000000000001', 'greenhouse', 'ab500003-0000-4000-8000-000000000001', 'pre-e5-1', 'Pending one', 'https://job-boards.greenhouse.io/pree5/jobs/1'),
  ('ab500004-0000-4000-8000-000000000002', 'greenhouse', 'ab500003-0000-4000-8000-000000000001', 'pre-e5-2', 'Pending retried', 'https://job-boards.greenhouse.io/pree5/jobs/2'),
  ('ab500004-0000-4000-8000-000000000003', 'greenhouse', 'ab500003-0000-4000-8000-000000000001', 'pre-e5-3', 'Delivered', 'https://job-boards.greenhouse.io/pree5/jobs/3'),
  ('ab500004-0000-4000-8000-000000000004', 'greenhouse', 'ab500003-0000-4000-8000-000000000001', 'pre-e5-4', 'Failed', 'https://job-boards.greenhouse.io/pree5/jobs/4'),
  ('ab500004-0000-4000-8000-000000000005', 'greenhouse', 'ab500003-0000-4000-8000-000000000001', 'pre-e5-5', 'Skipped', 'https://job-boards.greenhouse.io/pree5/jobs/5');
insert into public.job_notification_events (profile_id, job_id, event_type, status, priority, deterministic_score, attempt_count, delivered_at, error_classification) values
  ('ab500002-0000-4000-8000-000000000001', 'ab500004-0000-4000-8000-000000000001', 'new_eligible_job', 'pending', 'good', 75, 0, null, null),
  ('ab500002-0000-4000-8000-000000000001', 'ab500004-0000-4000-8000-000000000002', 'new_eligible_job', 'pending', 'good', 72, 1, null, 'timeout'),
  ('ab500002-0000-4000-8000-000000000001', 'ab500004-0000-4000-8000-000000000003', 'new_eligible_job', 'delivered', 'excellent', 90, 1, now(), null),
  ('ab500002-0000-4000-8000-000000000001', 'ab500004-0000-4000-8000-000000000004', 'new_eligible_job', 'failed', 'review', 60, 3, null, 'unauthorized'),
  ('ab500002-0000-4000-8000-000000000001', 'ab500004-0000-4000-8000-000000000005', 'new_eligible_job', 'skipped', 'review', 61, 0, null, null);
`,
  },
  {
    name: 'pre-Phase 2 (up to 202612110001): profiles before the matching filter groups',
    baseVersion: '202612110001',
    testsDir: 'supabase/upgrade-tests/pre-phase2',
    data: `
insert into auth.users (id, email) values ('eaaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'pre-phase2@rolepilot.test');
insert into public.app_users (user_id, role) values ('eaaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'user');
insert into public.candidate_profiles (id, user_id, name, accepted_seniorities, required_skills) values
  ('5aaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'eaaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Staff', array['senior', 'staff'], array['React']),
  ('5aaaaaa3-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'eaaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Mid', array['mid', 'senior'], array['SQL']),
  ('5aaaaaa4-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'eaaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Has lead', array['staff', 'lead'], array['Go']);
insert into public.target_companies (id, name, provider, board_identifier)
  values ('6aaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Pre Phase 2 Co', 'greenhouse', 'pre-phase2-upgrade');
insert into public.jobs (id, provider, target_company_id, external_id, title, original_url)
  values ('7aaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'greenhouse', '6aaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          'pre-phase2-1', 'Staff Engineer', 'https://job-boards.greenhouse.io/prephase2/jobs/1');
insert into public.job_user_statuses (profile_id, job_id, status)
  values ('5aaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '7aaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'saved');
`,
  },
];

let failed = false;
try {
  for (const scenario of scenarios) {
    console.log(`\n== Upgrade scenario: ${scenario.name}`);
    run(`npx supabase db reset --no-seed --version ${scenario.baseVersion}`);
    run(
      `docker exec -i ${dbContainer} psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q`,
      scenario.data,
    );
    run('npx supabase migration up');
    run(`npx supabase test db ${scenario.testsDir}`);
  }
} catch {
  failed = true;
} finally {
  try {
    run('npx supabase db reset');
  } catch {
    console.error('Could not restore the local database; run `npx supabase db reset`.');
    failed = true;
  }
}
process.exit(failed ? 1 : 0);
