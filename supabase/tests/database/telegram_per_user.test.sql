-- pgTAP checks for migration 202612110001 (Telegram per user, E5).
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

insert into auth.users (id, email) values
  ('81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'tg-a@rolepilot.test'),
  ('81bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'tg-b@rolepilot.test');
insert into public.app_users (user_id, role) values
  ('81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'user'),
  ('81bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'user');

create function pg_temp.h(c text) returns text language sql as $$ select repeat(c, 64) $$;
create function pg_temp.mk(u text, c text, ttl int default 600) returns timestamptz language sql as $$
  select public.create_telegram_link_code(u::uuid, pg_temp.h(c), ttl)
$$;
create function pg_temp.use(c text, chat bigint, upd bigint) returns text language sql as $$
  select public.consume_telegram_link_code(pg_temp.h(c), chat, upd)
$$;
create function pg_temp.active(u text) returns int language sql as $$
  select count(*)::int from public.telegram_link_codes
   where user_id = u::uuid and consumed_at is null and invalidated_at is null
$$;

-- Shape ----------------------------------------------------------------------------------------------
select has_table('public', 'telegram_links', 'telegram_links exists');
select has_table('public', 'telegram_link_codes', 'telegram_link_codes exists');
select has_table('public', 'telegram_processed_updates', 'telegram_processed_updates exists');
select throws_ok($$
  insert into public.telegram_link_codes (user_id, code_hash, expires_at)
  values ('81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'not-a-sha256', now())
$$, '23514', null, 'a code hash must be sha256 hex');

-- Generating a code ------------------------------------------------------------------------------------
select ok(pg_temp.mk('81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a') > now() + interval '9 minutes', 'a new code expires in about ten minutes');
select is(pg_temp.active('81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 1, 'one active code');
select ok(pg_temp.mk('81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'b') is not null, 'a second code is generated');
select is(pg_temp.active('81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 1, 'still one active code');
select isnt(
  (select invalidated_at from public.telegram_link_codes where code_hash = pg_temp.h('a')), null,
  'the previous code was invalidated');

-- Consuming --------------------------------------------------------------------------------------------
select is(pg_temp.use('a', 1001, 1), 'invalid', 'an invalidated code is invalid');
select is(pg_temp.use('9', 1001, 2), 'invalid', 'an unknown code is invalid');
select is(pg_temp.use('b', 1001, 3), 'linked', 'the active code links the chat');
select is((select chat_id from public.telegram_links where user_id = '81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 1001::bigint, 'the link stores the chat');
select is(pg_temp.use('b', 1001, 4), 'invalid', 'a used code cannot be reused');

-- A repeated update has no effect -------------------------------------------------------------------------
select pg_temp.mk('81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c');
select is(pg_temp.use('c', 1001, 3), 'duplicate_update', 'a repeated update id is ignored');
select is((select consumed_at from public.telegram_link_codes where code_hash = pg_temp.h('c')), null, 'and does not consume the code');

-- Expired -------------------------------------------------------------------------------------------------
select pg_temp.mk('81bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'd', -5);
select is(pg_temp.use('d', 2001, 5), 'expired', 'an expired code is reported as expired');
select is((select consumed_at from public.telegram_link_codes where code_hash = pg_temp.h('d')), null, 'and stays unconsumed');
select is((select count(*)::int from public.telegram_links where user_id = '81bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 0, 'and links nothing');

-- Chat already linked to another account -------------------------------------------------------------------
select pg_temp.mk('81bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'e');
select is(pg_temp.use('e', 1001, 6), 'chat_taken', 'a chat linked to another account is refused');
select is((select count(*)::int from public.telegram_links where user_id = '81bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 0, 'and the second account stays unlinked');
select isnt((select consumed_at from public.telegram_link_codes where code_hash = pg_temp.h('e')), null, 'the code is consumed');

-- Same account, same chat ------------------------------------------------------------------------------------
update public.telegram_links set linked_at = now() - interval '2 days'
  where user_id = '81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
select pg_temp.mk('81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'f');
select is(pg_temp.use('f', 1001, 7), 'already_linked', 'linking the same chat again changes nothing');
select ok((select linked_at < now() - interval '1 day' from public.telegram_links where user_id = '81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 'and keeps linked_at');

-- Changing chat refreshes linked_at ---------------------------------------------------------------------------
select pg_temp.mk('81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '1');
select is(pg_temp.use('1', 1002, 8), 'linked', 'a different chat replaces the link');
select is((select chat_id from public.telegram_links where user_id = '81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 1002::bigint, 'the new chat is stored');
select ok((select linked_at > now() - interval '1 hour' from public.telegram_links where user_id = '81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 'and linked_at is refreshed');

-- Old processed updates are cleaned up --------------------------------------------------------------------
insert into public.telegram_processed_updates (update_id, processed_at) values (900, now() - interval '8 days');
select pg_temp.mk('81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '2');
select pg_temp.use('2', 1002, 9);
select is((select count(*)::int from public.telegram_processed_updates where update_id = 900), 0, 'updates older than seven days are removed');
select is((select count(*)::int from public.telegram_processed_updates where update_id = 9), 1, 'recent ones are kept');

-- Unlinking ------------------------------------------------------------------------------------------------
select pg_temp.mk('81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '3');
select public.unlink_telegram('81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select is((select count(*)::int from public.telegram_links where user_id = '81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 0, 'unlinking removes the link');
select is(pg_temp.active('81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 0, 'and invalidates the active codes');
select is(pg_temp.use('3', 1002, 10), 'invalid', 'an invalidated-by-unlink code is invalid');

-- No access for signed-in users or anon ---------------------------------------------------------------------
insert into public.telegram_links (user_id, chat_id) values ('81bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 3001);
select pg_temp.mk('81bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '4');
set local role authenticated;
select is(
  (select (select count(*) from public.telegram_links) + (select count(*) from public.telegram_link_codes) + (select count(*) from public.telegram_processed_updates))::int,
  0, 'a signed-in user reads none of the three tables');
select throws_ok($$ insert into public.telegram_links (user_id, chat_id) values ('81aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 4001) $$,
  '42501', null, 'a signed-in user cannot link a chat directly');
reset role;
set local role anon;
select is((select count(*)::int from public.telegram_links), 0, 'anon reads no links');
reset role;
select function_privs_are('public', 'create_telegram_link_code', array['uuid', 'text', 'integer'], 'authenticated', array[]::text[], 'signed-in users cannot create codes');
select function_privs_are('public', 'consume_telegram_link_code', array['text', 'bigint', 'bigint'], 'anon', array[]::text[], 'anon cannot consume codes');
select function_privs_are('public', 'unlink_telegram', array['uuid'], 'authenticated', array[]::text[], 'signed-in users cannot call unlink directly');

select * from finish();
rollback;
