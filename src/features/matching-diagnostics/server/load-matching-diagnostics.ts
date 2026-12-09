import 'server-only';

import type { DataClient } from '@/features/auth/server/user-client';
import { listTargetCompanies } from '@/features/companies/server/target-companies';
import { listStatusesForJobs } from '@/features/job-actions/server/job-statuses';
import { listPersistedJobs } from '@/features/jobs/server/persisted-jobs';
import type { CandidateProfile } from '@/types/domain';
import { buildMatchingDiagnostics } from '../aggregations';

function within<T>(promise: Promise<T>, timeoutMs = 12_000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('timeout')), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timeout);
        resolve(value);
      },
      (error) => {
        clearTimeout(timeout);
        reject(error);
      },
    );
  });
}

/**
 * Same universe as the Caixa: the jobs visible to the selected profile, its manual jobs
 * included. Errors keep their code for the page's section diagnostics.
 */
export async function loadMatchingDiagnostics(profile: CandidateProfile, client?: DataClient) {
  const [jobs, companies] = await within(
    Promise.all([listPersistedJobs({ profileId: profile.id, client }), listTargetCompanies()]),
  );
  const statuses = await within(
    listStatusesForJobs(
      profile.id,
      jobs.map((job) => job.id),
      client,
    ),
  );
  return buildMatchingDiagnostics({
    profile,
    jobs,
    companyNames: new Map(companies.map((company) => [company.id, company.name])),
    statuses,
  });
}
