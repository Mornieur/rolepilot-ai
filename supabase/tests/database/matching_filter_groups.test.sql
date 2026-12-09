-- pgTAP checks for migration 202612120001 (matching filter groups, Phase 2).
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email) values
  ('82aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'mf-a@rolepilot.test'),
  ('82bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'mf-b@rolepilot.test');
insert into public.app_users (user_id, role) values
  ('82aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'user'),
  ('82bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'user');
insert into public.candidate_profiles (id, user_id, name) values
  ('83aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '82aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'A'),
  ('83bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '82bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'B');

-- Shape and defaults -----------------------------------------------------------------------------------
select col_default_is('public', 'candidate_profiles', 'seniority_blocking', 'false', 'seniority does not block by default');
select col_default_is('public', 'candidate_profiles', 'remote_scope', 'any', 'remote scope defaults to any country');
select col_default_is('public', 'candidate_profiles', 'required_coverage_percent', '50', 'coverage defaults to 50%');
select col_not_null('public', 'candidate_profiles', 'required_coverage_percent', 'coverage is required');

-- Constraints -------------------------------------------------------------------------------------------
select throws_ok($$
  update public.candidate_profiles set remote_scope = 'mars' where id = '83aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, '23514', null, 'remote scope accepts only any or brazil');
select throws_ok($$
  update public.candidate_profiles set required_coverage_percent = 101 where id = '83aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, '23514', null, 'coverage above 100% is rejected');
select throws_ok($$
  update public.candidate_profiles set required_coverage_percent = -1 where id = '83aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, '23514', null, 'negative coverage is rejected');
select lives_ok($$
  update public.candidate_profiles
     set remote_scope = 'brazil', required_coverage_percent = 0, seniority_blocking = true
   where id = '83aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, 'valid values are accepted, including 0% coverage');

-- RLS: each person changes only their own profile's filters ---------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"82bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}', true);
update public.candidate_profiles set required_coverage_percent = 10 where id = '83aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
update public.candidate_profiles set required_coverage_percent = 70 where id = '83bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
select is(
  (select required_coverage_percent from public.candidate_profiles where id = '83bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')::int,
  70, 'the owner changes their own coverage');
select is(
  (select count(*)::int from public.candidate_profiles where id = '83aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  0, 'another person''s profile is not even visible');
reset role;
select is(
  (select required_coverage_percent from public.candidate_profiles where id = '83aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')::int,
  0, 'another person cannot change it');

select * from finish();
rollback;
