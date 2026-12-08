-- pgTAP checks for migration 202612080001 (base résumé per candidate profile).
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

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

create function pg_temp.act_as(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

-- Shape ------------------------------------------------------------------------------------------
select has_table('public', 'candidate_resumes', 'candidate_resumes exists');
select col_is_pk('public', 'candidate_resumes', 'profile_id', 'one résumé per profile');
select throws_ok($$
  insert into public.candidate_resumes (profile_id, content, source)
  values ('1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '   ', 'pasted')
$$, '23514', null, 'blank content is rejected');
select throws_ok($$
  insert into public.candidate_resumes (profile_id, content, source)
  values ('1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', repeat('a', 30001), 'pasted')
$$, '23514', null, 'content over 30000 characters is rejected');
select throws_ok($$
  insert into public.candidate_resumes (profile_id, content, source)
  values ('1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'texto', 'docx')
$$, '23514', null, 'an unknown source is rejected');

-- Owner can create, read and edit through RLS ----------------------------------------------------
select pg_temp.act_as('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select lives_ok($$
  insert into public.candidate_resumes (profile_id, content, source)
  values ('1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Experiência: São Paulo — ação', 'pdf')
$$, 'the owner can save the résumé of their profile');
select lives_ok($$
  update public.candidate_resumes set content = 'Versão editada', source = 'pasted'
  where profile_id = '1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, 'the owner can edit it');
select is(
  (select content from public.candidate_resumes where profile_id = '1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  'Versão editada',
  'the owner reads the edited text'
);
select throws_ok($$
  insert into public.candidate_resumes (profile_id, content, source)
  values ('1bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'intrusa', 'pasted')
$$, '42501', null, 'an account cannot write the résumé of another profile');
reset role;

insert into public.candidate_resumes (profile_id, content, source)
values ('1bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Currículo da conta B', 'pasted');

-- Isolation between accounts ---------------------------------------------------------------------
select pg_temp.act_as('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select is_empty(
  $$ select 1 from public.candidate_resumes where profile_id = '1bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' $$,
  'an account cannot read the résumé of another profile'
);
update public.candidate_resumes set content = 'sequestrado' where profile_id = '1bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
delete from public.candidate_resumes where profile_id = '1bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
reset role;
select is(
  (select content from public.candidate_resumes where profile_id = '1bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  'Currículo da conta B',
  'an account cannot change or delete the résumé of another profile'
);

select pg_temp.act_as('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
select is(
  (select count(*)::int from public.candidate_resumes),
  2,
  'an admin reads every résumé, as the existing admin policy allows'
);
reset role;

set local role anon;
select is_empty($$ select 1 from public.candidate_resumes $$, 'anonymous requests see no résumé');
reset role;

-- Timestamps and cascade -------------------------------------------------------------------------
select ok(
  (select updated_at >= created_at from public.candidate_resumes
    where profile_id = '1aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  'updated_at is maintained'
);
select policies_are('public', 'candidate_resumes', array['candidate_resumes_owned']);
delete from public.candidate_profiles where id = '1bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
select is_empty(
  $$ select 1 from public.candidate_resumes where profile_id = '1bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' $$,
  'deleting a profile removes its résumé'
);

select * from finish();
rollback;
