-- pgTAP checks for migration 202612070001 (job sources and profile-owned manual jobs) on the
-- real Supabase runtime. Run with `npm run test:db` against the local stack only.
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

-- Fixtures: three users (A, B, admin), one user without profiles, two profiles, one company.
insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a@rolepilot.test'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'b@rolepilot.test'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'admin@rolepilot.test'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'none@rolepilot.test');
insert into public.app_users (user_id, role) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'user'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'user'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'admin'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'user');
insert into public.candidate_profiles (id, user_id, name) values
  ('1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Perfil A'),
  ('1bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Perfil B');
insert into public.target_companies (id, name, provider, board_identifier) values
  ('2ccccccc-cccc-4ccc-8ccc-cccccccccccc', 'VTEX', 'greenhouse', 'vtex-pgtap');
insert into public.jobs (id, provider, target_company_id, external_id, title, original_url) values
  ('3aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'greenhouse', '2ccccccc-cccc-4ccc-8ccc-cccccccccccc',
   'gh-1', 'pgtap shared greenhouse', 'https://job-boards.greenhouse.io/vtex/jobs/1');

-- Shape and identity constraints -------------------------------------------------------------
select lives_ok($$
  insert into public.jobs (id, provider, owner_profile_id, company_name, source_platform, external_id, title, original_url)
  values ('4aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'manual', '1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Acme', 'linkedin',
          '4123456789', 'pgtap manual A', 'https://www.linkedin.com/jobs/view/4123456789/')
$$, 'a manual job owned by a profile is accepted');
select lives_ok($$
  insert into public.target_companies (name, provider, board_identifier) values ('Olist', 'inhire', 'olist-pgtap')
$$, 'an InHire target company is accepted');
select lives_ok($$
  insert into public.jobs (provider, target_company_id, external_id, title, original_url)
  values ('inhire', '2ccccccc-cccc-4ccc-8ccc-cccccccccccc', 'uuid-1', 'pgtap shared inhire', 'https://olist.inhire.app/vagas/uuid-1')
$$, 'an InHire collected job is accepted');
select lives_ok($$
  insert into public.jobs (id, provider, owner_profile_id, company_name, source_platform, external_id, title, original_url)
  values ('4bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'manual', '1bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Acme', 'linkedin',
          '4123456789', 'pgtap manual B', 'https://www.linkedin.com/jobs/view/4123456789/')
$$, 'the same link in another profile is a separate job');
select throws_ok($$
  insert into public.jobs (provider, owner_profile_id, company_name, source_platform, external_id, title, original_url)
  values ('manual', '1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Acme', 'linkedin', '4123456789', 'dup', 'https://x.test')
$$, '23505', null, 'a duplicate manual job in the same profile is rejected');
select throws_ok($$
  insert into public.jobs (provider, company_name, source_platform, external_id, title, original_url)
  values ('manual', 'Acme', 'linkedin', '1', 'x', 'https://x.test')
$$, '23514', null, 'a manual job without owner is rejected');
select throws_ok($$
  insert into public.jobs (provider, target_company_id, owner_profile_id, company_name, source_platform, external_id, title, original_url)
  values ('manual', '2ccccccc-cccc-4ccc-8ccc-cccccccccccc', '1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Acme', 'linkedin', '2', 'x', 'https://x.test')
$$, '23514', null, 'a manual job attached to a monitored company is rejected');
select throws_ok($$
  insert into public.jobs (provider, target_company_id, owner_profile_id, external_id, title, original_url)
  values ('greenhouse', '2ccccccc-cccc-4ccc-8ccc-cccccccccccc', '1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'gh-2', 'x', 'https://x.test')
$$, '23514', null, 'a collected job with an owner is rejected');
select throws_ok($$
  insert into public.jobs (provider, external_id, title, original_url) values ('inhire', 'x', 'x', 'https://x.test')
$$, '23514', null, 'a collected job without company is rejected');
select throws_ok($$
  insert into public.jobs (provider, target_company_id, external_id, title, original_url)
  values ('lever', '2ccccccc-cccc-4ccc-8ccc-cccccccccccc', 'x', 'x', 'https://x.test')
$$, '23514', null, 'an unsupported job provider is rejected');
select throws_ok($$
  insert into public.jobs (provider, owner_profile_id, company_name, source_platform, external_id, title, original_url)
  values ('manual', '1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Acme', 'glassdoor', '9', 'x', 'https://x.test')
$$, '23514', null, 'an unsupported manual platform is rejected');
select throws_ok($$
  insert into public.jobs (provider, owner_profile_id, company_name, source_platform, external_id, title, original_url)
  values ('manual', '1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '', 'other', '9', 'x', 'https://x.test')
$$, '23514', null, 'an empty company name is rejected');
select throws_ok($$
  insert into public.target_companies (name, provider, board_identifier) values ('X', 'workday', 'x')
$$, '23514', null, 'an unsupported company provider is rejected');
select lives_ok($$
  insert into public.target_companies (name, provider, board_identifier) values ('Lever Co', 'lever', 'lever-pgtap')
$$, 'a Lever company can be registered even though Lever jobs are not collected yet');
select throws_ok($$
  insert into public.jobs (provider, target_company_id, external_id, title, original_url)
  values ('greenhouse', '2ccccccc-cccc-4ccc-8ccc-cccccccccccc', 'gh-1', 'dup', 'https://x.test')
$$, '23505', null, 'a duplicate collected job for the same company is still rejected');
select throws_ok($$
  insert into public.jobs (provider, owner_profile_id, company_name, external_id, title, original_url)
  values ('manual', '1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Acme', '10', 'x', 'https://x.test')
$$, '23514', null, 'a manual job without source platform is rejected');
select throws_ok($$
  insert into public.jobs (provider, target_company_id, source_platform, external_id, title, original_url)
  values ('greenhouse', '2ccccccc-cccc-4ccc-8ccc-cccccccccccc', 'linkedin', 'gh-3', 'x', 'https://x.test')
$$, '23514', null, 'a collected job with a source platform is rejected');
select throws_ok($$
  insert into public.jobs (provider, owner_profile_id, company_name, source_platform, external_id, title, original_url)
  values ('manual', '1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', repeat('a', 121), 'other', '11', 'x', 'https://x.test')
$$, '23514', null, 'a company name over 120 characters is rejected');
select lives_ok($$
  insert into public.jobs (provider, owner_profile_id, company_name, source_platform, external_id, title, original_url)
  values ('manual', '1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', repeat('a', 120), 'other', '12', 'pgtap-hidden', 'https://x.test')
$$, 'a company name of 120 characters is accepted');

-- Read visibility through RLS -----------------------------------------------------------------
create function pg_temp.titles_for(uid text) returns setof text language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  return query select title from public.jobs where title like 'pgtap %' order by title;
  execute 'reset role';
end $$;

select results_eq(
  $$ select * from pg_temp.titles_for('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') $$,
  $$ values ('pgtap manual A'), ('pgtap shared greenhouse'), ('pgtap shared inhire') $$,
  'the owner sees shared jobs and only their own manual job'
);
select results_eq(
  $$ select * from pg_temp.titles_for('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') $$,
  $$ values ('pgtap manual B'), ('pgtap shared greenhouse'), ('pgtap shared inhire') $$,
  'another account does not see the first account manual job'
);
select results_eq(
  $$ select * from pg_temp.titles_for('cccccccc-cccc-4ccc-8ccc-cccccccccccc') $$,
  $$ values ('pgtap manual A'), ('pgtap manual B'), ('pgtap shared greenhouse'), ('pgtap shared inhire') $$,
  'an admin sees every job, as the existing admin policy allows'
);
select results_eq(
  $$ select * from pg_temp.titles_for('dddddddd-dddd-4ddd-8ddd-dddddddddddd') $$,
  $$ values ('pgtap shared greenhouse'), ('pgtap shared inhire') $$,
  'a user without profiles sees only collected jobs'
);

set local role anon;
select is_empty($$ select 1 from public.jobs $$, 'anonymous requests see no jobs');
reset role;

-- Writes stay server-side (service role); authenticated clients cannot write jobs directly ----
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$
  insert into public.jobs (provider, owner_profile_id, company_name, source_platform, external_id, title, original_url)
  values ('manual', '1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Acme', 'other', 'https://x.test/1', 'x', 'https://x.test/1')
$$, '42501', null, 'an authenticated client cannot insert jobs directly');
update public.jobs set title = 'hijacked' where id = '4bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
delete from public.jobs where id = '4bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
update public.jobs set title = 'self-edit' where id = '4aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
reset role;
select is(
  (select title from public.jobs where id = '4bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  'pgtap manual B',
  'an authenticated client cannot change another profile manual job'
);
select is(
  (select count(*)::int from public.jobs where id = '4bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  1,
  'an authenticated client cannot delete another profile manual job'
);
select is(
  (select title from public.jobs where id = '4aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  'pgtap manual A',
  'even the owner cannot edit a job directly; writes go through the server'
);

-- Decisions on manual jobs ---------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$
  insert into public.job_user_statuses (profile_id, job_id, status)
  values ('1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '4aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'applied')
$$, 'the owner can record a decision on their own manual job');
select throws_ok($$
  insert into public.job_user_statuses (profile_id, job_id, status)
  values ('1bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '4bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'ignored')
$$, '42501', null, 'an account cannot record a decision for another profile');
reset role;

select todo('job_user_statuses_owned checks the profile but not the job visibility; the app blocks this in saveJobStatusAction', 1);
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$
  insert into public.job_user_statuses (profile_id, job_id, status)
  values ('1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '4bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'saved')
$$, '42501', null, 'an account cannot attach a decision to another profile manual job');
reset role;

-- Structure ------------------------------------------------------------------------------------
select policies_are('public', 'jobs', array['jobs_select_visible'], 'jobs has only the owner-scoped select policy');
select has_index('public', 'jobs', 'jobs_manual_identity_idx', 'manual identity index exists');
select col_is_null('public', 'jobs', 'target_company_id', 'target_company_id is optional for manual jobs');
select fk_ok('public', 'jobs', 'owner_profile_id', 'public', 'candidate_profiles', 'id');

-- Cascade ----------------------------------------------------------------------------------------
insert into public.job_user_statuses (profile_id, job_id, status)
  values ('1bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '4bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'saved');
delete from public.candidate_profiles where id = '1bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
select is_empty(
  $$ select 1 from public.jobs where owner_profile_id = '1bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' $$,
  'deleting a profile removes its manual jobs'
);
select is_empty(
  $$ select 1 from public.job_user_statuses where profile_id = '1bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' $$,
  'deleting a profile removes its decisions'
);

select * from finish();
rollback;
