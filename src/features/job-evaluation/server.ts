import 'server-only';
import { evaluateJob, sortEvaluations } from '@/features/job-evaluation/evaluate';
import type { DeterministicJobEvaluation } from '@/features/job-evaluation/types';
import type { CandidateProfile } from '@/types/domain';
import { getCandidateProfileById } from '@/features/profiles/server/candidate-profiles';
import { listPersistedJobs } from '@/features/jobs/server/persisted-jobs';
import type { DataClient } from '@/features/auth/server/user-client';
export async function evaluatePersistedJobsForProfile(
  profileId: string,
): Promise<DeterministicJobEvaluation[]> {
  const profile = await getCandidateProfileById(profileId);
  if (!profile) throw new Error('The selected profile could not be found.');

  return evaluatePersistedJobs(profile);
}

export async function evaluatePersistedJobs(
  profile: CandidateProfile,
  client?: DataClient,
): Promise<DeterministicJobEvaluation[]> {
  return sortEvaluations(
    (await listPersistedJobs({ profileId: profile.id, client })).map((persistedJob) =>
      evaluateJob(profile, persistedJob),
    ),
  );
}
