-- Upgrade checks for 202612120001 on profiles created before it (see verify-legacy-upgrade.mjs).
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select is(
  (select accepted_seniorities from public.candidate_profiles where id = '5aaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  array['senior', 'staff', 'lead', 'manager', 'head'],
  'a profile that accepted staff keeps matching lead, manager and head titles'
);
select is(
  (select accepted_seniorities from public.candidate_profiles where id = '5aaaaaa3-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  array['mid', 'senior'],
  'a profile without staff is unchanged'
);
select is(
  (select accepted_seniorities from public.candidate_profiles where id = '5aaaaaa4-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  array['staff', 'lead', 'manager', 'head'],
  'a value already present is not duplicated'
);
select is(
  (select count(*)::int from public.candidate_profiles
    where seniority_blocking = false and remote_scope = 'any' and required_coverage_percent = 50),
  3,
  'existing profiles get the defaults that keep today''s behaviour'
);
select is(
  (select required_skills from public.candidate_profiles where id = '5aaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  array['React'],
  'other profile fields are untouched'
);
select is(
  (select count(*)::int from public.job_user_statuses where profile_id = '5aaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  1,
  'decisions of the upgraded profile are preserved'
);

select * from finish();
rollback;
