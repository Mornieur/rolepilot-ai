-- pgTAP checks for migration 202612100001 (application tracking, E4).
begin;
create extension if not exists pgtap with schema extensions;
select plan(47);

insert into auth.users (id, email) values
  ('71aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'track-a@rolepilot.test'),
  ('71bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'track-b@rolepilot.test'),
  ('71cccccc-cccc-4ccc-8ccc-cccccccccccc', 'track-admin@rolepilot.test');
insert into public.app_users (user_id, role) values
  ('71aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'user'),
  ('71bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'user'),
  ('71cccccc-cccc-4ccc-8ccc-cccccccccccc', 'admin');
insert into public.candidate_profiles (id, user_id, name) values
  ('72aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '71aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Track A'),
  ('72bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '71bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Track B');
insert into public.target_companies (id, name, provider, board_identifier) values
  ('73cccccc-cccc-4ccc-8ccc-cccccccccccc', 'Track Co', 'greenhouse', 'track-co-pgtap');
insert into public.jobs (id, provider, target_company_id, external_id, title, original_url) values
  ('74aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'greenhouse', '73cccccc-cccc-4ccc-8ccc-cccccccccccc',
   'gh-track-1', 'tracked shared job', 'https://job-boards.greenhouse.io/trackco/jobs/1');
insert into public.jobs (id, provider, owner_profile_id, company_name, source_platform, external_id, title, original_url) values
  ('74bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'manual', '72bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Acme', 'linkedin',
   '4200000002', 'manual job of B', 'https://www.linkedin.com/jobs/view/4200000002/');

create function pg_temp.act_as(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.req(n int) returns uuid language sql as $$
  select ('75000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.change(p_to text, p_expected text, p_n int) returns text language sql as $$
  select outcome || ':' || coalesce(stage, '-')
  from public.change_job_application_stage('72aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '74aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', p_to, p_expected, pg_temp.req(p_n))
$$;
create function pg_temp.undo(p_expected text, p_n int) returns text language sql as $$
  select outcome || ':' || coalesce(stage, '-')
  from public.undo_job_application_stage('72aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '74aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', p_expected, pg_temp.req(p_n))
$$;

-- Shape ------------------------------------------------------------------------------------------
select has_table('public', 'job_applications', 'job_applications exists');
select has_table('public', 'job_application_events', 'job_application_events exists');

-- Marking a job as applied opens the application ---------------------------------------------------
select lives_ok($$
  insert into public.job_user_statuses (profile_id, job_id, status, notes)
  values ('72aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '74aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'applied', 'minhas notas')
$$, 'an applied decision is stored');
select is(
  (select count(*)::int from public.job_applications where profile_id = '72aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and stage = 'applied' and applied_at is not null),
  1, 'it opens one application at stage applied with a known date');
select is(
  (select count(*)::int from public.job_application_events e join public.job_applications a on a.id = e.application_id
    where a.profile_id = '72aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and e.kind = 'created' and e.from_stage is null and e.to_stage = 'applied'),
  1, 'and one created event');
select lives_ok($$
  update public.job_user_statuses set status = 'applied' where profile_id = '72aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, 'repeating applied is accepted');
select lives_ok($$
  update public.job_user_statuses set status = 'saved' where profile_id = '72aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, 'changing the triage decision afterwards is accepted');
select is(
  (select count(*)::int from public.job_applications where profile_id = '72aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  1, 'repeating applied or changing the triage neither duplicates nor removes the application');
select is((select count(*)::int from public.job_application_events e join public.job_applications a on a.id = e.application_id
  where a.profile_id = '72aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 1, 'and adds no event');
select is(
  (select notes from public.job_user_statuses where profile_id = '72aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  'minhas notas', 'notes are preserved');
select throws_ok($$
  update public.job_user_statuses set notes = repeat('x', 2001) where profile_id = '72aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, '23514', null, 'notes longer than 2000 characters are rejected');

-- Stage changes --------------------------------------------------------------------------------------
select is(pg_temp.change('interview', 'applied', 1), 'changed:interview', 'a stage change is applied');
select is(pg_temp.change('interview', 'interview', 2), 'unchanged:interview', 'the same stage is unchanged');
select is(pg_temp.change('offer', 'applied', 3), 'conflict:interview', 'a stale expected stage is a conflict');
select is(pg_temp.change('offer', 'applied', 1), 'duplicate:interview', 'a resubmitted request is a duplicate');
select is((select count(*)::int from public.job_application_events where kind = 'change'), 1,
  'unchanged, conflict and duplicate add no event');
select is(pg_temp.change('offer', 'interview', 4), 'changed:offer', 'a second change is applied');
select throws_ok($$ select pg_temp.change('hired', 'offer', 5) $$, '22023', null, 'an unknown stage is rejected');
select is(
  (select outcome from public.change_job_application_stage('72aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '74bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'offer', 'applied', pg_temp.req(6))),
  'not_found', 'a missing application is reported');

-- Undo is a stack ------------------------------------------------------------------------------------
select is(pg_temp.undo('interview', 10), 'conflict:offer', 'undo with a stale expected stage is a conflict');
select is(pg_temp.undo('offer', 11), 'undone:interview', 'the first undo reverts the latest change');
select is(pg_temp.undo('offer', 11), 'duplicate:interview', 'a resubmitted undo is a duplicate');
select is(pg_temp.undo('interview', 12), 'undone:applied', 'the second undo goes back one more stage');
select is(pg_temp.undo('applied', 13), 'nothing_to_undo:applied', 'then there is nothing left to undo');
-- Undo interleaved with new changes: each undo pops the newest change that is still in effect.
select is(pg_temp.change('withdrawn', 'applied', 14), 'changed:withdrawn', 'a mistaken change after undoing');
select is(pg_temp.undo('withdrawn', 15), 'undone:applied', 'the mistaken change is corrected');
select is(pg_temp.change('interview', 'applied', 16), 'changed:interview', 'a new change after the correction');
select is(pg_temp.change('offer', 'interview', 17), 'changed:offer', 'and another one');
select is(pg_temp.undo('offer', 18), 'undone:interview', 'undo reverts the newest change only');
select is(pg_temp.undo('interview', 19), 'undone:applied', 'the next undo skips changes already corrected');
select is(pg_temp.undo('applied', 20), 'nothing_to_undo:applied', 'corrected changes are never undone twice');
select is(
  (select a.stage from public.job_applications a where a.profile_id = '72aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  (select e.to_stage from public.job_application_events e join public.job_applications a on a.id = e.application_id
    where a.profile_id = '72aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' order by e.created_at desc, e.id desc limit 1),
  'the current stage is the to_stage of the newest event');

-- RLS ------------------------------------------------------------------------------------------------
insert into public.job_user_statuses (profile_id, job_id, status)
values ('72bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '74aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'applied');

select pg_temp.act_as('71aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select is((select count(*)::int from public.job_applications), 1, 'the owner reads only their application');
select is((select count(*)::int from public.job_application_events), 11, 'and its 11 events');
reset role;

select pg_temp.act_as('71bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
select is((select count(*)::int from public.job_applications where profile_id = '72aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 0,
  'another account cannot read the application');
select is((select count(*)::int from public.job_application_events), 1, 'nor its events (only its own created event)');
select throws_ok($$
  insert into public.job_applications (profile_id, job_id) values ('72aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '74aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')
$$, '42501', null, 'an account cannot insert applications directly');
update public.job_applications set stage = 'offer';
reset role;
select is((select count(*)::int from public.job_applications where stage = 'offer'), 0, 'an account cannot update applications');

select throws_ok($$
  insert into public.job_applications (profile_id, job_id) values ('72aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '74bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')
$$, '42501', null, 'even the service path cannot open an application on another profile''s manual job');
select throws_ok($$
  insert into public.job_user_statuses (profile_id, job_id, status)
  values ('72aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '74bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'applied')
$$, '42501', null, 'nor record a decision on it');

select pg_temp.act_as('71cccccc-cccc-4ccc-8ccc-cccccccccccc');
select is((select count(*)::int from public.job_applications where profile_id in ('72aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '72bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')), 2,
  'an admin reads the applications of every account');
reset role;

set local role anon;
select is((select count(*)::int from public.job_applications), 0, 'anon reads no applications');
reset role;

update public.jobs set is_active = false where id = '74aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
select pg_temp.act_as('71aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select is((select count(*)::int from public.job_applications), 1, 'a closed collected job keeps its application readable');
reset role;

-- Structure ------------------------------------------------------------------------------------------
select function_privs_are('public', 'change_job_application_stage', array['uuid', 'uuid', 'text', 'text', 'uuid'], 'authenticated', array[]::text[],
  'signed-in users cannot call the change function');
select function_privs_are('public', 'undo_job_application_stage', array['uuid', 'uuid', 'text', 'uuid'], 'authenticated', array[]::text[],
  'signed-in users cannot call the undo function');
select policies_are('public', 'job_applications', array['job_applications_select_owned'], 'applications have only a select policy');
select policies_are('public', 'job_application_events', array['job_application_events_select_owned'], 'events have only a select policy');

select * from finish();
rollback;
