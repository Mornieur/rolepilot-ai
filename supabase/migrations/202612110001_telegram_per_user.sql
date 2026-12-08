-- E5: Telegram per user. Each account links its own private chat; notifications for a profile go
-- to the chat linked by the profile's owner. All three tables are server-only (RLS on, no
-- policies): the service role reaches them through the functions below.

create table public.telegram_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  chat_id bigint not null unique,
  linked_at timestamptz not null default now()
);

create table public.telegram_link_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  invalidated_at timestamptz
);
create index telegram_link_codes_active_idx
  on public.telegram_link_codes (user_id)
  where consumed_at is null and invalidated_at is null;

create table public.telegram_processed_updates (
  update_id bigint primary key,
  processed_at timestamptz not null default now()
);

alter table public.telegram_links enable row level security;
alter table public.telegram_link_codes enable row level security;
alter table public.telegram_processed_updates enable row level security;

-- Generating a code cancels the previous active ones of the same user, atomically.
create function public.create_telegram_link_code(
  p_user_id uuid,
  p_code_hash text,
  p_ttl_seconds integer default 600
) returns timestamptz
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_expires_at timestamptz := now() + make_interval(secs => p_ttl_seconds);
begin
  update public.telegram_link_codes
     set invalidated_at = now()
   where user_id = p_user_id and consumed_at is null and invalidated_at is null;
  insert into public.telegram_link_codes (user_id, code_hash, expires_at)
  values (p_user_id, p_code_hash, v_expires_at);
  return v_expires_at;
end $$;

-- Consumes a code received by the webhook. Returns one of: linked, already_linked, expired,
-- invalid, chat_taken, duplicate_update.
create function public.consume_telegram_link_code(
  p_code_hash text,
  p_chat_id bigint,
  p_update_id bigint
) returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_inserted bigint;
  v_user_id uuid;
  v_existing_chat bigint;
begin
  insert into public.telegram_processed_updates (update_id) values (p_update_id)
  on conflict (update_id) do nothing
  returning update_id into v_inserted;
  if v_inserted is null then
    return 'duplicate_update';
  end if;
  delete from public.telegram_processed_updates where processed_at < now() - interval '7 days';

  update public.telegram_link_codes
     set consumed_at = now()
   where code_hash = p_code_hash
     and consumed_at is null and invalidated_at is null and expires_at > now()
  returning user_id into v_user_id;

  if v_user_id is null then
    if exists (
      select 1 from public.telegram_link_codes
       where code_hash = p_code_hash
         and consumed_at is null and invalidated_at is null and expires_at <= now()
    ) then
      return 'expired';
    end if;
    return 'invalid';
  end if;

  if exists (
    select 1 from public.telegram_links where chat_id = p_chat_id and user_id <> v_user_id
  ) then
    return 'chat_taken';
  end if;

  select chat_id into v_existing_chat from public.telegram_links where user_id = v_user_id;
  if v_existing_chat is not null and v_existing_chat = p_chat_id then
    return 'already_linked';
  end if;

  begin
    insert into public.telegram_links (user_id, chat_id, linked_at)
    values (v_user_id, p_chat_id, now())
    on conflict (user_id) do update set chat_id = excluded.chat_id, linked_at = now();
  exception when unique_violation then
    -- Another transaction linked this chat to a different account meanwhile.
    return 'chat_taken';
  end;
  return 'linked';
end $$;

create function public.unlink_telegram(p_user_id uuid) returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  delete from public.telegram_links where user_id = p_user_id;
  update public.telegram_link_codes
     set invalidated_at = now()
   where user_id = p_user_id and consumed_at is null and invalidated_at is null;
end $$;

revoke execute on function public.create_telegram_link_code(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.create_telegram_link_code(uuid, text, integer) to service_role;
revoke execute on function public.consume_telegram_link_code(text, bigint, bigint) from public, anon, authenticated;
grant execute on function public.consume_telegram_link_code(text, bigint, bigint) to service_role;
revoke execute on function public.unlink_telegram(uuid) from public, anon, authenticated;
grant execute on function public.unlink_telegram(uuid) to service_role;

-- Delivery outcomes without a recipient.
alter table public.job_notification_events
  drop constraint job_notification_events_error_classification_check;
alter table public.job_notification_events
  add constraint job_notification_events_error_classification_check
  check (error_classification is null or error_classification in (
    'configuration', 'timeout', 'unauthorized', 'rate_limit', 'bad_request',
    'telegram_unavailable', 'persistence_failure', 'unknown',
    'recipient_not_linked', 'created_before_link'
  ));

-- Transition: before E5 notifications went to one global chat and no link exists yet. Pending
-- events are closed as skipped so no old batch is sent (nor to a global chat) once users link
-- their chats. Delivered, failed and already skipped events are left untouched.
update public.job_notification_events
   set status = 'skipped', error_classification = 'created_before_link'
 where status = 'pending';
