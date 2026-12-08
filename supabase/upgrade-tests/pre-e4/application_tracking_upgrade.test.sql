-- Run by scripts/db/verify-legacy-upgrade.mjs after decisions were recorded on the schema up to
-- 202612090001 (before E4) and migration 202612100001 was applied on top of them.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

select is(
  (select count(*)::int from public.job_applications where profile_id = '5ffffff1-ffff-4fff-8fff-ffffffffffff'),
  2, 'the two applied decisions became applications');
select ok(
  (select bool_and(stage = 'applied' and applied_at is null) from public.job_applications
    where profile_id = '5ffffff1-ffff-4fff-8fff-ffffffffffff'),
  'imported applications are at stage applied with an unknown date');
select is(
  (select count(*)::int from public.job_application_events e join public.job_applications a on a.id = e.application_id
    where a.profile_id = '5ffffff1-ffff-4fff-8fff-ffffffffffff' and e.kind = 'imported' and e.from_stage is null and e.to_stage = 'applied'),
  2, 'each one has exactly one imported event');
select is(
  (select count(*)::int from public.job_application_events e join public.job_applications a on a.id = e.application_id
    where a.profile_id = '5ffffff1-ffff-4fff-8fff-ffffffffffff'),
  2, 'and no other event');
select is(
  (select notes from public.job_user_statuses where job_id = '7ffffff1-ffff-4fff-8fff-ffffffffffff'),
  'nota da candidatura', 'notes of an applied decision are intact');
select is(
  (select notes from public.job_user_statuses where job_id = '7ffffff3-ffff-4fff-8fff-ffffffffffff'),
  'sem interesse', 'notes of a rejected decision are intact');
select is(
  (select count(*)::int from public.job_applications a
    where a.job_id in ('7ffffff3-ffff-4fff-8fff-ffffffffffff', '7ffffff4-ffff-4fff-8fff-ffffffffffff')),
  0, 'rejected and saved decisions did not become applications');
select is(
  (select count(*)::int from pg_policies where tablename = 'job_user_statuses' and policyname = 'job_user_statuses_owned'
    and with_check like '%owner_profile_id%'),
  1, 'the decision policy now checks the job visibility');
select is(
  (select count(*)::int from pg_trigger where tgname = 'job_user_statuses_open_application' and not tgisinternal),
  1, 'the trigger that opens applications is active');

select * from finish();
rollback;
