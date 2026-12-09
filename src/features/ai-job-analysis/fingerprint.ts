import 'server-only';

import { createHash } from 'node:crypto';
import type { CandidateProfile, PersistedJob } from '@/types/domain';
import type { DeterministicJobEvaluation } from '@/features/job-evaluation/types';
import { AI_JOB_ANALYSIS_CONTRACT_VERSION } from '@/features/ai-job-analysis/prompt';
import { shapeAiJobRequest } from '@/features/ai-job-analysis/request-shaping';

/** Fingerprint of the v1 contract (input only). Kept to tell "contract changed" from "data changed". */
function legacyFingerprint(
  profile: CandidateProfile,
  job: PersistedJob,
  evaluation: DeterministicJobEvaluation,
) {
  return createHash('sha256')
    .update(JSON.stringify(shapeAiJobRequest(profile, job, evaluation)))
    .digest('hex');
}

/** Identifies the analysis input and the contract it was produced under. */
export function getAiAnalysisInputFingerprint(
  profile: CandidateProfile,
  job: PersistedJob,
  evaluation: DeterministicJobEvaluation,
) {
  return createHash('sha256')
    .update(
      JSON.stringify({
        contract: AI_JOB_ANALYSIS_CONTRACT_VERSION,
        input: shapeAiJobRequest(profile, job, evaluation),
      }),
    )
    .digest('hex');
}

export type AiAnalysisStaleness = null | 'contract' | 'data';

/**
 * Why a saved analysis is not current: `null` (current), `contract` (same profile and job data,
 * produced by an older analysis contract — e.g. the v1 answers in English) or `data` (the
 * profile or the job changed since). A missing fingerprint counts as `data`.
 */
export function getAiAnalysisStaleness(
  storedFingerprint: string | null,
  profile: CandidateProfile,
  job: PersistedJob,
  evaluation: DeterministicJobEvaluation,
): AiAnalysisStaleness {
  if (storedFingerprint === getAiAnalysisInputFingerprint(profile, job, evaluation)) return null;
  if (storedFingerprint === legacyFingerprint(profile, job, evaluation)) return 'contract';
  return 'data';
}
