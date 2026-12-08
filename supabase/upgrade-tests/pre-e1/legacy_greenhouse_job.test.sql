-- Run by scripts/db/verify-legacy-upgrade.mjs after a Greenhouse job was created on the
-- pre-E1 schema (up to 202608180001) and migration 202612070001 was applied on top of it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

select is(
  (select provider from public.jobs where external_id = 'legacy-gh-upgrade'),
  'greenhouse',
  'the legacy Greenhouse job survives the migration unchanged'
);
select ok(
  (select owner_profile_id is null and source_platform is null and company_name is null
     and target_company_id is not null
     from public.jobs where external_id = 'legacy-gh-upgrade'),
  'the legacy job keeps the collected-job shape (shared, attached to its company)'
);
select is(
  (select status from public.job_user_statuses s join public.jobs j on j.id = s.job_id
    where j.external_id = 'legacy-gh-upgrade'),
  'saved',
  'decisions recorded before the migration are kept'
);

select set_config('request.jwt.claims', '{"sub":"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee","role":"authenticated"}', true);
set local role authenticated;
select is(
  (select count(*)::int from public.jobs where external_id = 'legacy-gh-upgrade'),
  1,
  'any authenticated account still reads the legacy shared job'
);
reset role;

select lives_ok($$
  update public.jobs set last_seen_at = now(), missing_successful_runs = 0
  where external_id = 'legacy-gh-upgrade'
$$, 'collection can still update the legacy job under the new constraints');

select * from finish();
rollback;
