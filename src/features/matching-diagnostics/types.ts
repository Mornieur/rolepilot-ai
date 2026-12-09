import type { DeterministicJobEvaluation } from '@/features/job-evaluation/types';
import type { CandidateProfile, JobUserStatus } from '@/types/domain';

export type DiagnosticJob = DeterministicJobEvaluation & {
  companyName: string;
  decision: JobUserStatus;
  hardReasonCodes: string[];
  warningCodes: string[];
  exactlyOneHardRule: boolean;
};

export type Count = { label: string; count: number; percentage?: number };

export type MatchingDiagnostics = {
  profile: CandidateProfile;
  /** total = active + inactive (closed). eligible/rejected and every breakdown are over active. */
  jobs: { total: number; active: number; inactive: number; eligible: number; rejected: number };
  eligibleRate: number;
  byCompany: Array<{ company: string; eligible: number; rejected: number }>;
  scoreBuckets: Count[];
  /** Each discarded job once, under its main reason: the counts add up to `jobs.rejected`. */
  primaryRejectionReasons: Count[];
  /** Every failing rule: a job with two failures counts in both. */
  rejectionReasons: Count[];
  warnings: Count[];
  workModels: Count[];
  seniorities: Count[];
  topEligible: DiagnosticJob[];
  borderlineRejected: DiagnosticJob[];
  falsePositives: DiagnosticJob[];
  falseNegatives: DiagnosticJob[];
  decisions: Record<JobUserStatus, number>;
  decisionComparison: Array<{
    decision: Exclude<JobUserStatus, 'new'>;
    count: number;
    eligible: number;
    rejected: number;
    averageScore: number | null;
  }>;
  crossCheck: Record<string, number>;
  qualitySignals: Record<string, number>;
};
