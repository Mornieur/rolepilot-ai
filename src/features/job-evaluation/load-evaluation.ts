import 'server-only';

import {
  getAiAnalysisStaleness,
  type AiAnalysisStaleness,
} from '@/features/ai-job-analysis/fingerprint';
import { listLatestAiAnalysesForJobs } from '@/features/ai-job-analysis/server/job-ai-analyses';
import type { PersistedAiJobAnalysis } from '@/features/ai-job-analysis/types';
import type { DataClient } from '@/features/auth/server/user-client';
import { readProfileDecisions } from '@/features/job-actions/server/job-statuses';
import { evaluatePersistedJobs } from '@/features/job-evaluation/server';
import type { DeterministicJobEvaluation } from '@/features/job-evaluation/types';
import { loadSection, type Section } from '@/lib/diagnostics';
import type { CandidateProfile, JobUserStatus } from '@/types/domain';

export type EvaluationRanking = {
  /** Ranked evaluations shown: active jobs, plus closed ones when `includeClosed`. */
  results: DeterministicJobEvaluation[];
  /** Closed jobs of the profile's universe, counted even when hidden. */
  closedCount: number;
  includeClosed: boolean;
};
export type EvaluationDecisions = {
  statuses: Record<string, JobUserStatus>;
  /** Jobs with a stored decision RolePilot does not know: shown as "decisão desconhecida". */
  unknownJobIds: string[];
};
/** `staleReason`: why the saved analysis is not current (null when it is). */
export type EvaluationAnalyses = Record<
  string,
  PersistedAiJobAnalysis & { stale: boolean; staleReason: AiAnalysisStaleness }
>;

export type EvaluationView = {
  ranking: Section<EvaluationRanking>;
  /** Null when there is no ranking to attach decisions or analyses to. */
  decisions: Section<EvaluationDecisions> | null;
  analyses: Section<EvaluationAnalyses> | null;
};

/**
 * Avaliar vagas in three independent sections. The ranking is deterministic and only needs the
 * jobs; the decisions and the previous analyses are complementary. If only a complementary read
 * fails, the ranking stays on screen and the page says exactly which part is unavailable.
 */
export async function loadEvaluation(
  profile: CandidateProfile,
  options: { includeClosed: boolean; client?: DataClient },
): Promise<EvaluationView> {
  const ranking = await loadSection('avaliar vagas', async () => {
    const all = await evaluatePersistedJobs(profile, options.client);
    const isActive = (result: DeterministicJobEvaluation) => result.job.isActive ?? true;
    return {
      results: options.includeClosed ? all : all.filter(isActive),
      closedCount: all.filter((result) => !isActive(result)).length,
      includeClosed: options.includeClosed,
    } satisfies EvaluationRanking;
  });
  if (!ranking.ok) return { ranking, decisions: null, analyses: null };

  const shown = ranking.data.results;
  const eligible = shown.filter((result) => result.eligible);
  const [decisions, analyses] = await Promise.all([
    loadSection('carregar decisões', async () => {
      const loaded = await readProfileDecisions(
        profile.id,
        shown.map((result) => result.job.id),
        options.client,
      );
      return {
        statuses: loaded.statuses,
        unknownJobIds: [...loaded.unknownJobIds],
      } satisfies EvaluationDecisions;
    }),
    loadSection('carregar análises anteriores', async () => {
      const latest = await listLatestAiAnalysesForJobs(
        profile.id,
        eligible.map((result) => result.job.id),
        options.client,
      );
      return Object.fromEntries(
        eligible.flatMap((result) => {
          const analysis = latest[result.job.id];
          if (!analysis) return [];
          const staleReason = getAiAnalysisStaleness(
            analysis.inputFingerprint,
            profile,
            result.job,
            result,
          );
          return [[result.job.id, { ...analysis, stale: staleReason !== null, staleReason }]];
        }),
      ) satisfies EvaluationAnalyses;
    }),
  ]);
  return { ranking, decisions, analyses };
}
