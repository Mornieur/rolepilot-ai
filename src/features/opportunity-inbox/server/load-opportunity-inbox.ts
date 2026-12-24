import 'server-only';

import type { DataClient } from '@/features/auth/server/user-client';
import { listTargetCompanies } from '@/features/companies/server/target-companies';
import { listStatusesForJobs } from '@/features/job-actions/server/job-statuses';
import { listPersistedJobs } from '@/features/jobs/server/persisted-jobs';
import { buildInboxOpportunities, summarizeInbox } from '@/features/opportunity-inbox/inbox';
import type { CandidateProfile } from '@/types/domain';

/**
 * The profile's visible jobs (every page), the companies and the profile's decisions (read by
 * profile, joined here). The queue needs the decisions to hide what was already decided, so a
 * failure in any read fails the Caixa as a whole; the original error, with its code, reaches
 * the page's section diagnostics instead of a generic message.
 */
export async function loadOpportunityInbox(
  profile: CandidateProfile,
  now = new Date(),
  client?: DataClient,
) {
  const [jobs, companies] = await Promise.all([
    listPersistedJobs({ profileId: profile.id, client }),
    listTargetCompanies(),
  ]);
  const statuses = await listStatusesForJobs(
    profile.id,
    jobs.map((job) => job.id),
    client,
  );
  const opportunities = buildInboxOpportunities({
    profile,
    jobs,
    companyNames: new Map(companies.map((company) => [company.id, company.name])),
    statuses,
    now,
  });
  // The description was only needed for matching: the Caixa never shows it. Sending it to the
  // browser made the navigation payload grow with every collected job (~1.3 MB for 900 jobs).
  const lean = opportunities.map((opportunity) => ({
    ...opportunity,
    job: { ...opportunity.job, descriptionText: null },
  }));
  return { opportunities: lean, summary: summarizeInbox(lean) };
}
