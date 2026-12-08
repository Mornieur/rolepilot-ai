-- E3: application kits generated from a profile's base résumé for one job.
-- History is append-only: a failed or invalid generation never touches previous rows.

create table public.application_kits (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.candidate_profiles(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  -- One row per explicit click: a resubmitted request returns the same kit.
  request_id uuid not null unique,
  resume_fingerprint text not null check (resume_fingerprint ~ '^[0-9a-f]{64}$'),
  resume_updated_at timestamptz not null,
  questions jsonb not null default '[]'::jsonb check (jsonb_typeof(questions) = 'array'),
  kit jsonb not null check (jsonb_typeof(kit) = 'object'),
  schema_version text not null check (char_length(btrim(schema_version)) > 0),
  provider text not null check (provider = 'gemini'),
  model text not null check (char_length(btrim(model)) > 0),
  latency_ms integer check (latency_ms is null or latency_ms >= 0),
  input_tokens integer check (input_tokens is null or input_tokens >= 0),
  output_tokens integer check (output_tokens is null or output_tokens >= 0),
  total_tokens integer check (total_tokens is null or total_tokens >= 0),
  created_at timestamptz not null default now()
);

create index application_kits_profile_job_created_at_idx
  on public.application_kits (profile_id, job_id, created_at desc);

-- A kit may only exist for a job the profile can see: shared (collected) jobs, or manual jobs
-- owned by that same profile. Enforced for every writer, service role included.
create function public.application_kits_require_visible_job()
returns trigger language plpgsql set search_path = public
as $$
begin
  if not exists (
    select 1 from public.jobs j
    where j.id = new.job_id
      and (j.owner_profile_id is null or j.owner_profile_id = new.profile_id)
  ) then
    raise exception 'job % is not visible to profile %', new.job_id, new.profile_id
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger application_kits_require_visible_job
before insert or update of profile_id, job_id on public.application_kits
for each row execute function public.application_kits_require_visible_job();

alter table public.application_kits enable row level security;

-- Read-only for people: the profile owner (or an admin) and only while the job stays visible to
-- that profile. Writes go through the server, which authorizes first.
create policy application_kits_select_owned on public.application_kits for select to authenticated
using (
  (
    public.is_app_admin()
    or exists (
      select 1 from public.candidate_profiles p
      where p.id = profile_id and p.user_id = auth.uid()
    )
  )
  and exists (
    select 1 from public.jobs j
    where j.id = job_id and (j.owner_profile_id is null or j.owner_profile_id = profile_id)
  )
);

-- Short-lived lock so a double click or two tabs cannot start two generations for the same
-- profile and job. A lock older than the stale window is taken over (crashed request).
create table public.application_kit_locks (
  profile_id uuid not null references public.candidate_profiles(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  locked_at timestamptz not null default now(),
  primary key (profile_id, job_id)
);

alter table public.application_kit_locks enable row level security;
-- No policy: only the service role touches locks.

-- Returns the lock token (its locked_at) when acquired, or null when another request holds it.
-- The holder releases with that token, so it can never delete a lock taken over by someone else.
create function public.try_lock_application_kit(
  p_profile_id uuid,
  p_job_id uuid,
  p_stale_seconds integer default 120
)
returns timestamptz language plpgsql set search_path = public
as $$
declare
  token timestamptz := clock_timestamp();
  acquired timestamptz;
begin
  insert into public.application_kit_locks as l (profile_id, job_id, locked_at)
  values (p_profile_id, p_job_id, token)
  on conflict (profile_id, job_id) do update set locked_at = excluded.locked_at
    where l.locked_at < now() - make_interval(secs => p_stale_seconds)
  returning l.locked_at into acquired;
  return acquired;
end;
$$;

revoke execute on function public.try_lock_application_kit(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.try_lock_application_kit(uuid, uuid, integer) to service_role;
revoke execute on function public.application_kits_require_visible_job() from public, anon, authenticated;
