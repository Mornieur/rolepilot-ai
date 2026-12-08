-- pgTAP checks for migration 202612090001 (application kits and generation locks).
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a@rolepilot.test'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'b@rolepilot.test'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'admin@rolepilot.test');
insert into public.app_users (user_id, role) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'user'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'user'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'admin');
insert into public.candidate_profiles (id, user_id, name) values
  ('1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Perfil A'),
  ('1bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Perfil B');
insert into public.target_companies (id, name, provider, board_identifier) values
  ('2ccccccc-cccc-4ccc-8ccc-cccccccccccc', 'VTEX', 'greenhouse', 'vtex-kit-pgtap');
insert into public.jobs (id, provider, target_company_id, external_id, title, original_url) values
  ('3aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'greenhouse', '2ccccccc-cccc-4ccc-8ccc-cccccccccccc',
   'gh-kit-1', 'shared job', 'https://job-boards.greenhouse.io/vtex/jobs/1');
insert into public.jobs (id, provider, owner_profile_id, company_name, source_platform, external_id, title, original_url) values
  ('4aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'manual', '1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Acme', 'linkedin',
   '4100000001', 'manual job A', 'https://www.linkedin.com/jobs/view/4100000001/'),
  ('4bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'manual', '1bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Acme', 'linkedin',
   '4100000002', 'manual job B', 'https://www.linkedin.com/jobs/view/4100000002/');

create function pg_temp.kit(p_profile uuid, p_job uuid, p_request uuid) returns void language sql as $$
  insert into public.application_kits
    (profile_id, job_id, request_id, resume_fingerprint, resume_updated_at, kit, schema_version, provider, model)
  values (p_profile, p_job, p_request, repeat('a', 64), now(), '{"tailoredResume":"x"}', '1', 'gemini', 'test-model');
$$;
create function pg_temp.act_as(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

-- Shape and constraints -------------------------------------------------------------------------
select has_table('public', 'application_kits', 'application_kits exists');
select has_table('public', 'application_kit_locks', 'application_kit_locks exists');
select lives_ok($$ select pg_temp.kit('1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '3aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '5aaaaaaa-0000-4000-8000-000000000001') $$,
  'a kit for a shared job is stored');
select lives_ok($$ select pg_temp.kit('1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '3aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '5aaaaaaa-0000-4000-8000-000000000002') $$,
  'history keeps a second kit for the same profile and job');
select lives_ok($$ select pg_temp.kit('1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '4aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '5aaaaaaa-0000-4000-8000-000000000003') $$,
  'a kit for the profile''s own manual job is stored');
select lives_ok($$ select pg_temp.kit('1bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '3aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '5bbbbbbb-0000-4000-8000-000000000001') $$,
  'another profile stores its own kit for the shared job');
select throws_ok($$ select pg_temp.kit('1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '4bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '5aaaaaaa-0000-4000-8000-000000000004') $$,
  '42501', null, 'even the service path cannot attach a kit to another profile''s manual job');
select throws_ok($$ select pg_temp.kit('1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '3aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '5aaaaaaa-0000-4000-8000-000000000001') $$,
  '23505', null, 'a repeated request id is rejected');
select throws_ok($$
  insert into public.application_kits (profile_id, job_id, request_id, resume_fingerprint, resume_updated_at, kit, schema_version, provider, model)
  values ('1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '3aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', gen_random_uuid(), 'not-a-hash', now(), '{}', '1', 'gemini', 'm')
$$, '23514', null, 'the résumé fingerprint must be a sha256 hex digest');
select throws_ok($$
  update public.application_kits set job_id = '4bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  where request_id = '5aaaaaaa-0000-4000-8000-000000000001'
$$, '42501', null, 'a kit cannot be moved to an invisible job');

-- RLS: owners read their own kits only; nobody writes through the API ----------------------------
select pg_temp.act_as('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select is((select count(*)::int from public.application_kits), 3, 'the owner reads the 3 kits of their profile');
select is(
  (select count(*)::int from public.application_kits where profile_id = '1bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  0, 'the owner cannot read another account''s kits');
select throws_ok($$ select pg_temp.kit('1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '3aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', gen_random_uuid()) $$,
  '42501', null, 'an account cannot insert kits directly');
update public.application_kits set model = 'tampered';
delete from public.application_kits;
reset role;
select is((select count(*)::int from public.application_kits where model = 'tampered'), 0, 'an account cannot edit kits');
select is((select count(*)::int from public.application_kits), 4, 'an account cannot delete kits');

select pg_temp.act_as('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
select is((select count(*)::int from public.application_kits), 1, 'the other account reads only its own kit');
reset role;

select pg_temp.act_as('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
select is((select count(*)::int from public.application_kits), 4, 'an admin reads every kit');
reset role;

set local role anon;
select is((select count(*)::int from public.application_kits), 0, 'anon reads nothing');
reset role;

-- Generation lock --------------------------------------------------------------------------------
select isnt(public.try_lock_application_kit('1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '3aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  null, 'the first request takes the lock and gets a token');
select is(public.try_lock_application_kit('1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '3aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  null, 'a concurrent request (double click) is refused');
update public.application_kit_locks set locked_at = now() - interval '10 minutes';
select isnt(public.try_lock_application_kit('1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '3aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  null, 'a stale lock from a crashed request is taken over');
select function_privs_are('public', 'try_lock_application_kit', array['uuid', 'uuid', 'integer'], 'authenticated', array[]::text[],
  'signed-in users cannot call the lock function');

select * from finish();
rollback;
