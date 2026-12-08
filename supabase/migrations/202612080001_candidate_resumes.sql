-- E2: base résumé per candidate profile. Only the text confirmed by the person is stored; an
-- imported PDF is read in the browser and never uploaded or kept.

create table public.candidate_resumes (
  profile_id uuid primary key references public.candidate_profiles(id) on delete cascade,
  content text not null check (char_length(btrim(content)) between 1 and 30000),
  source text not null check (source in ('pasted', 'pdf')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger candidate_resumes_set_updated_at before update on public.candidate_resumes
for each row execute function public.set_updated_at();

alter table public.candidate_resumes enable row level security;

-- Same ownership rule as the other profile-owned tables: the profile's user or an admin.
create policy candidate_resumes_owned on public.candidate_resumes for all to authenticated
using (
  public.is_app_admin()
  or exists (
    select 1 from public.candidate_profiles p where p.id = profile_id and p.user_id = auth.uid()
  )
)
with check (
  public.is_app_admin()
  or exists (
    select 1 from public.candidate_profiles p where p.id = profile_id and p.user_id = auth.uid()
  )
);
