-- Run by scripts/db/verify-legacy-upgrade.mjs after notification events were created on the schema
-- up to 202612100001 (before E5) and migration 202612110001 was applied on top of them.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select is(
  (select count(*)::int from public.job_notification_events where status = 'pending'),
  0, 'no pending event survives the upgrade');
select is(
  (select count(*)::int from public.job_notification_events
    where status = 'skipped' and error_classification = 'created_before_link'),
  2, 'the two pending events became skipped / created_before_link');
select is(
  (select status || ':' || coalesce(error_classification, '-') from public.job_notification_events
    where job_id = 'ab500004-0000-4000-8000-000000000003'),
  'delivered:-', 'a delivered event is intact');
select isnt(
  (select delivered_at from public.job_notification_events where job_id = 'ab500004-0000-4000-8000-000000000003'),
  null, 'with its delivery date');
select is(
  (select status || ':' || coalesce(error_classification, '-') || ':' || attempt_count from public.job_notification_events
    where job_id = 'ab500004-0000-4000-8000-000000000004'),
  'failed:unauthorized:3', 'a failed event is intact');
select is(
  (select status || ':' || coalesce(error_classification, '-') from public.job_notification_events
    where job_id = 'ab500004-0000-4000-8000-000000000005'),
  'skipped:-', 'an already skipped event is intact');
select is(
  (select count(*)::int from public.telegram_links), 0, 'no chat is linked after the upgrade');

select * from finish();
rollback;
