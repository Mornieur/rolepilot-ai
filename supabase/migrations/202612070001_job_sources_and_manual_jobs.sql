-- E1: InHire as a collected source, and profile-owned manual jobs captured from LinkedIn,
-- Indeed or another job page. Manual jobs are entered by the person; RolePilot never fetches
-- those pages. Existing rows keep their meaning: every current job is a shared Greenhouse job.

alter table public.target_companies drop constraint target_companies_provider_check;
alter table public.target_companies
  add constraint target_companies_provider_check check (provider in ('greenhouse', 'inhire', 'lever'));

alter table public.jobs drop constraint jobs_provider_check;
alter table public.jobs alter column target_company_id drop not null;
alter table public.jobs
  add column owner_profile_id uuid references public.candidate_profiles(id) on delete cascade,
  add column company_name text,
  add column source_platform text;

alter table public.jobs
  add constraint jobs_provider_check check (provider in ('greenhouse', 'inhire', 'manual')),
  add constraint jobs_company_name_length check (
    company_name is null or char_length(company_name) between 1 and 120
  ),
  add constraint jobs_source_platform_check check (
    source_platform is null or source_platform in ('linkedin', 'indeed', 'other')
  ),
  -- Collected jobs belong to a monitored company and are shared; manual jobs belong to exactly
  -- one candidate profile and carry their own company name.
  add constraint jobs_source_shape_check check (
    (
      provider = 'manual'
      and target_company_id is null
      and owner_profile_id is not null
      and company_name is not null
      and source_platform is not null
    )
    or (
      provider <> 'manual'
      and target_company_id is not null
      and owner_profile_id is null
      and source_platform is null
    )
  );

-- A manual job is unique per profile and source identity; resubmitting updates the same row.
create unique index jobs_manual_identity_idx
  on public.jobs (owner_profile_id, source_platform, external_id)
  where provider = 'manual';
create index jobs_owner_profile_id_idx on public.jobs (owner_profile_id)
  where owner_profile_id is not null;

-- Shared jobs stay readable by every authenticated user; a manual job only by the owner of its
-- profile or an admin.
drop policy jobs_select_authenticated on public.jobs;
create policy jobs_select_visible on public.jobs for select to authenticated using (
  owner_profile_id is null
  or public.is_app_admin()
  or exists (
    select 1 from public.candidate_profiles p
    where p.id = owner_profile_id and p.user_id = auth.uid()
  )
);
