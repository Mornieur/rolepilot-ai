-- E4: application tracking. Marking a job as `applied` (a triage decision in job_user_statuses)
-- opens one application; its stage then follows the hiring process, with an append-only event log.
-- The triage decision `rejected` ("Não tenho interesse") is the person's own choice and has nothing
-- to do with the application stage `rejected` (the company declined).

-- A row about (profile, job) may only exist when the job is visible to that profile: shared
-- (collected) jobs, or manual jobs owned by that same profile. Enforced for every writer, service
-- role included.
create function public.require_job_visible_to_profile()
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

revoke execute on function public.require_job_visible_to_profile() from public, anon, authenticated;

-- Decisions: close the gap where the policy only checked the profile, not the job's visibility.
drop policy job_user_statuses_owned on public.job_user_statuses;
create policy job_user_statuses_owned on public.job_user_statuses for all to authenticated
using (
  (
    public.is_app_admin()
    or exists (select 1 from public.candidate_profiles p where p.id = profile_id and p.user_id = auth.uid())
  )
  and exists (
    select 1 from public.jobs j
    where j.id = job_id and (j.owner_profile_id is null or j.owner_profile_id = profile_id)
  )
)
with check (
  (
    public.is_app_admin()
    or exists (select 1 from public.candidate_profiles p where p.id = profile_id and p.user_id = auth.uid())
  )
  and exists (
    select 1 from public.jobs j
    where j.id = job_id and (j.owner_profile_id is null or j.owner_profile_id = profile_id)
  )
);

create trigger job_user_statuses_require_visible_job
before insert or update of profile_id, job_id on public.job_user_statuses
for each row execute function public.require_job_visible_to_profile();

-- NOT VALID: rows written before E4 are not re-checked; every new write is.
alter table public.job_user_statuses
  add constraint job_user_statuses_notes_length check (notes is null or char_length(notes) <= 2000) not valid;

-- Applications ------------------------------------------------------------------------------------
create table public.job_applications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.candidate_profiles(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  stage text not null default 'applied'
    check (stage in ('applied', 'interview', 'offer', 'rejected', 'withdrawn')),
  -- Null means the date is unknown (applications imported from before E4).
  applied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (profile_id, job_id)
);

create trigger job_applications_set_updated_at before update on public.job_applications
for each row execute function public.set_updated_at();
create trigger job_applications_require_visible_job
before insert or update of profile_id, job_id on public.job_applications
for each row execute function public.require_job_visible_to_profile();

alter table public.job_applications enable row level security;

-- Read-only for people; every write goes through the server (which authorizes first) or the
-- functions below.
create policy job_applications_select_owned on public.job_applications for select to authenticated
using (
  (
    public.is_app_admin()
    or exists (select 1 from public.candidate_profiles p where p.id = profile_id and p.user_id = auth.uid())
  )
  and exists (
    select 1 from public.jobs j
    where j.id = job_id and (j.owner_profile_id is null or j.owner_profile_id = profile_id)
  )
);

create table public.job_application_events (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.job_applications(id) on delete cascade,
  kind text not null check (kind in ('created', 'imported', 'change', 'correction')),
  from_stage text check (from_stage is null or from_stage in ('applied', 'interview', 'offer', 'rejected', 'withdrawn')),
  to_stage text not null check (to_stage in ('applied', 'interview', 'offer', 'rejected', 'withdrawn')),
  undoes_event_id uuid references public.job_application_events(id),
  -- One row per explicit click: a resubmitted request does not add a second event.
  request_id uuid unique,
  created_at timestamptz not null default clock_timestamp()
);

create index job_application_events_application_created_at_idx
  on public.job_application_events (application_id, created_at);

alter table public.job_application_events enable row level security;

-- Events are append-only and read-only for people.
create policy job_application_events_select_owned on public.job_application_events for select to authenticated
using (
  exists (
    select 1 from public.job_applications a
    where a.id = application_id
      and (
        public.is_app_admin()
        or exists (select 1 from public.candidate_profiles p where p.id = a.profile_id and p.user_id = auth.uid())
      )
      and exists (
        select 1 from public.jobs j
        where j.id = a.job_id and (j.owner_profile_id is null or j.owner_profile_id = a.profile_id)
      )
  )
);

-- Opening an application -------------------------------------------------------------------------
-- Marking a job as applied opens the application once. Repeating `applied`, or changing the
-- triage decision afterwards, never alters or removes it.
create function public.open_application_from_decision()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  new_application_id uuid;
begin
  if new.status = 'applied' then
    insert into public.job_applications (profile_id, job_id, stage, applied_at)
    values (new.profile_id, new.job_id, 'applied', now())
    on conflict (profile_id, job_id) do nothing
    returning id into new_application_id;
    if new_application_id is not null then
      insert into public.job_application_events (application_id, kind, from_stage, to_stage)
      values (new_application_id, 'created', null, 'applied');
    end if;
  end if;
  return null;
end;
$$;

revoke execute on function public.open_application_from_decision() from public, anon, authenticated;

create trigger job_user_statuses_open_application
after insert or update of status on public.job_user_statuses
for each row execute function public.open_application_from_decision();

-- Backfill ---------------------------------------------------------------------------------------
-- Decisions already marked as applied become applications. applied_at stays NULL on purpose:
-- job_user_statuses.created_at/updated_at do not say when the person applied (updated_at changes
-- on every later upsert), so any date taken from them would be wrong.
with imported as (
  insert into public.job_applications (profile_id, job_id, stage, applied_at)
  select s.profile_id, s.job_id, 'applied', null
  from public.job_user_statuses s
  join public.jobs j on j.id = s.job_id
  where s.status = 'applied'
    and (j.owner_profile_id is null or j.owner_profile_id = s.profile_id)
  on conflict (profile_id, job_id) do nothing
  returning id
)
insert into public.job_application_events (application_id, kind, from_stage, to_stage)
select id, 'imported', null, 'applied' from imported;

-- Stage changes ----------------------------------------------------------------------------------
-- The current stage is always the to_stage of the newest event. Each function locks the
-- application row, so two tabs cannot interleave.
create function public.change_job_application_stage(
  p_profile_id uuid,
  p_job_id uuid,
  p_to_stage text,
  p_expected_stage text,
  p_request_id uuid
)
returns table (outcome text, stage text)
language plpgsql set search_path = public
as $$
#variable_conflict use_column
declare
  v_id uuid;
  v_current text;
begin
  if p_to_stage is null or p_to_stage not in ('applied', 'interview', 'offer', 'rejected', 'withdrawn') then
    raise exception 'invalid application stage' using errcode = '22023';
  end if;

  select a.id, a.stage into v_id, v_current
  from public.job_applications a
  where a.profile_id = p_profile_id and a.job_id = p_job_id
  for update;
  if v_id is null then
    return query select 'not_found'::text, null::text;
    return;
  end if;

  if exists (
    select 1 from public.job_application_events e
    where e.request_id = p_request_id and e.application_id = v_id
  ) then
    return query select 'duplicate'::text, v_current;
    return;
  end if;
  if v_current is distinct from p_expected_stage then
    return query select 'conflict'::text, v_current;
    return;
  end if;
  if p_to_stage = v_current then
    return query select 'unchanged'::text, v_current;
    return;
  end if;

  update public.job_applications a set stage = p_to_stage where a.id = v_id;
  insert into public.job_application_events (application_id, kind, from_stage, to_stage, request_id)
  values (v_id, 'change', v_current, p_to_stage, p_request_id);
  return query select 'changed'::text, p_to_stage;
end;
$$;

-- Reverts the newest `change` that has not been reverted yet (stack semantics): two undos in a row
-- go back two stages.
create function public.undo_job_application_stage(
  p_profile_id uuid,
  p_job_id uuid,
  p_expected_stage text,
  p_request_id uuid
)
returns table (outcome text, stage text)
language plpgsql set search_path = public
as $$
#variable_conflict use_column
declare
  v_id uuid;
  v_current text;
  v_event_id uuid;
  v_back_to text;
begin
  select a.id, a.stage into v_id, v_current
  from public.job_applications a
  where a.profile_id = p_profile_id and a.job_id = p_job_id
  for update;
  if v_id is null then
    return query select 'not_found'::text, null::text;
    return;
  end if;

  if exists (
    select 1 from public.job_application_events e
    where e.request_id = p_request_id and e.application_id = v_id
  ) then
    return query select 'duplicate'::text, v_current;
    return;
  end if;
  if v_current is distinct from p_expected_stage then
    return query select 'conflict'::text, v_current;
    return;
  end if;

  select e.id, e.from_stage into v_event_id, v_back_to
  from public.job_application_events e
  where e.application_id = v_id
    and e.kind = 'change'
    and not exists (
      select 1 from public.job_application_events c
      where c.kind = 'correction' and c.undoes_event_id = e.id
    )
  order by e.created_at desc, e.id desc
  limit 1;
  if v_event_id is null then
    return query select 'nothing_to_undo'::text, v_current;
    return;
  end if;

  update public.job_applications a set stage = v_back_to where a.id = v_id;
  insert into public.job_application_events
    (application_id, kind, from_stage, to_stage, undoes_event_id, request_id)
  values (v_id, 'correction', v_current, v_back_to, v_event_id, p_request_id);
  return query select 'undone'::text, v_back_to;
end;
$$;

revoke execute on function public.change_job_application_stage(uuid, uuid, text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.change_job_application_stage(uuid, uuid, text, text, uuid) to service_role;
revoke execute on function public.undo_job_application_stage(uuid, uuid, text, uuid)
  from public, anon, authenticated;
grant execute on function public.undo_job_application_stage(uuid, uuid, text, uuid) to service_role;
