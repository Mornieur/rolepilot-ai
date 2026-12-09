-- Phase 2 (post-launch review): matching filter groups.
-- * seniority_blocking: when true, a job whose title shows a seniority the profile does not accept
--   is discarded. A job with no detectable seniority is never discarded for it. Default false keeps
--   today's behaviour (seniority only changes the score).
-- * remote_scope: 'any' (today's behaviour) or 'brazil', where a remote job must not be restricted to
--   another country.
-- * required_coverage_percent: minimum share of the required skills a job must mention (was a fixed
--   50% in code).
-- * Seniority values are split: 'staff' used to also match Tech Lead, Manager, Head and Director
--   titles. Those are now 'lead', 'manager' and 'head'. Profiles that accepted 'staff' keep matching
--   the same jobs, because the new values are added to them here; each person can remove them.
-- Values stay in text[] with no check constraint, as before: the app filters unknown values.

alter table public.candidate_profiles
  add column seniority_blocking boolean not null default false,
  add column remote_scope text not null default 'any'
    constraint candidate_profiles_remote_scope_check check (remote_scope in ('any', 'brazil')),
  add column required_coverage_percent smallint not null default 50
    constraint candidate_profiles_required_coverage_check
      check (required_coverage_percent between 0 and 100);

update public.candidate_profiles
set accepted_seniorities = accepted_seniorities || array(
  select value from unnest(array['lead', 'manager', 'head']) as value
  where not value = any (accepted_seniorities)
)
where 'staff' = any (accepted_seniorities);
