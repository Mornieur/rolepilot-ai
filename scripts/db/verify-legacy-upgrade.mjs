// Proves migration 202612070001 on top of data created with the previous schema.
// Local only: resets the disposable local Supabase database, never a remote project.
//   1. reset the local DB up to 202608180001 (pre-E1 schema)
//   2. insert a Greenhouse company, job, profile and decision as the old app would
//   3. apply the pending migrations and run supabase/upgrade-tests with pgTAP
//   4. reset the local DB back to the full migration chain plus seed
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const preE1Version = '202608180001';
const projectId = /"project_id"\s*:\s*"([^"]+)"/.exec(
  readFileSync(new URL('../../supabase/config.jsonc', import.meta.url), 'utf8'),
)?.[1];
if (!projectId) throw new Error('project_id not found in supabase/config.jsonc');
const dbContainer = `supabase_db_${projectId}`;
const run = (command, input) =>
  execSync(command, { stdio: input ? ['pipe', 'inherit', 'inherit'] : 'inherit', input });

const legacyData = `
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
`;

let failed = false;
try {
  run(`npx supabase db reset --no-seed --version ${preE1Version}`);
  run(
    `docker exec -i ${dbContainer} psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q`,
    legacyData,
  );
  run('npx supabase migration up');
  run('npx supabase test db supabase/upgrade-tests');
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
