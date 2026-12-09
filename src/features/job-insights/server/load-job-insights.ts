import 'server-only';
import { getCandidateProfileById } from '@/features/profiles/server/candidate-profiles';
import { listPersistedJobs } from '@/features/jobs/server/persisted-jobs';
import { listTargetCompanies } from '@/features/companies/server/target-companies';
import { getSupabaseUserClient } from '@/features/auth/server/user-client';
import { readAllPages } from '@/lib/paged-reads';
import { buildJobInsights } from '../aggregations';
import type { InsightPeriod } from '../periods';
import { evaluateJob } from '@/features/job-evaluation/evaluate';

export class JobInsightsDataError extends Error {
  constructor() {
    super('A visão geral está indisponível no momento. Tente novamente.');
  }
}
export async function loadJobInsights(
  profileId: string,
  period: InsightPeriod,
  scope: 'all' | 'relevant' = 'all',
) {
  const profile = await getCandidateProfileById(profileId);
  if (!profile) return null;
  try {
    const client = await getSupabaseUserClient();
    const [jobs, companies, statusRows] = await Promise.all([
      listPersistedJobs({ profileId: profile.id, client }),
      listTargetCompanies(),
      // Every page: a single select stops at PostgREST's 1,000-row cap without warning.
      readAllPages<{ profile_id: string; job_id: string; status: string }>(
        'carregar decisões',
        (from, to) =>
          client
            .from('job_user_statuses')
            .select('profile_id, job_id, status')
            .eq('profile_id', profileId)
            .order('job_id', { ascending: true })
            .range(from, to),
      ),
    ]);
    return buildJobInsights({
      profile,
      period,
      jobs: scope === 'relevant' ? jobs.filter((job) => evaluateJob(profile, job).eligible) : jobs,
      companies: new Map(companies.map((company) => [company.id, company.name])),
      statuses: statusRows.map((row) => ({
        profileId: row.profile_id,
        jobId: row.job_id,
        status: row.status as 'saved' | 'ignored' | 'applied' | 'rejected',
      })),
      now: new Date(),
    });
  } catch {
    throw new JobInsightsDataError();
  }
}
