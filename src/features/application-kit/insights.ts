import type { PersistedAiJobAnalysis } from '@/features/ai-job-analysis/types';
import type { ResearchDossier } from '@/features/opportunity-intelligence/types';

/** What was already learnt about the job, used only to decide what matters most in the résumé. */
export type KitInsights = {
  strengths: string[];
  gaps: string[];
  emphasize: string[];
  expectedTopics: string[];
  companyContext: string;
};

export type KitStep = { id: 'analysis' | 'research'; done: boolean };

type Sources = {
  analysis: Pick<PersistedAiJobAnalysis, 'analysis'> | null;
  dossier: Pick<ResearchDossier, 'status' | 'structuredResult'> | null;
};

/**
 * The steps a job needs before its résumé can be generated. An older result counts: it was already
 * read by the person, who may refresh it. The analysis is not asked for when the job does not
 * match the profile, because the app does not offer it there.
 */
export function kitSteps({
  analysis,
  dossier,
  canAnalyze,
}: Sources & { canAnalyze: boolean }): KitStep[] {
  const steps: KitStep[] = [];
  if (analysis || canAnalyze) steps.push({ id: 'analysis', done: Boolean(analysis) });
  steps.push({
    id: 'research',
    done: dossier?.status === 'completed' && Boolean(dossier.structuredResult),
  });
  return steps;
}

/** Each source has its own limit, so one never pushes the other out. */
const short = (list: string[]) =>
  list
    .map((text) => text.trim().slice(0, 200))
    .filter(Boolean)
    .slice(0, 5);

export function shapeKitInsights({ analysis, dossier }: Sources): KitInsights {
  const result = analysis?.analysis;
  const research = dossier?.structuredResult;
  return {
    strengths: [
      ...short(result?.strengths.map((item) => `${item.title}: ${item.evidence}`) ?? []),
      ...short(research?.candidateFit.alreadyStrong ?? []),
    ],
    gaps: [
      ...short(result?.gaps.map((gap) => gap.title) ?? []),
      ...short(research?.candidateFit.realGaps ?? []),
    ],
    emphasize: short(research?.applicationPositioning.emphasize ?? []),
    expectedTopics: short(research?.preparation.mustReview.map((item) => item.topic) ?? []),
    companyContext: research?.company.engineeringContext.trim().slice(0, 300) ?? '',
  };
}
