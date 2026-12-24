'use client';

import { useActionState, type ReactNode } from 'react';
import { Button, Surface } from '@/components/feitoza-ui';
import { PendingLabel } from '@/components/pending-label';
import { analyzeJobAction } from '@/features/ai-job-analysis/actions';
import {
  initialAiAnalysisActionState,
  type AiAnalysisActionState,
} from '@/features/ai-job-analysis/action-state';
import type { PersistedAiJobAnalysis } from '@/features/ai-job-analysis/types';

const recommendationLabels = {
  strong_apply: 'Candidatar-se com prioridade',
  apply: 'Candidatar-se',
  consider: 'Considerar',
  skip: 'Não recomendar',
} as const;
const confidenceLabels = {
  low: 'baixa',
  medium: 'média',
  high: 'alta',
} as const;

type ShownAnalysis = PersistedAiJobAnalysis & {
  stale: boolean;
  staleReason?: 'contract' | 'data' | null;
};

/**
 * The card's badge and this panel show the same analysis: a new one reaches the card through
 * `onAnalyzed` with the row the server persisted, and this panel renders whatever the card holds
 * (`latestAnalysis`). Without `onAnalyzed` (standalone use) the panel shows its own result.
 */
export function AiAnalysisCard({
  profileId,
  jobId,
  latestAnalysis,
  unavailable = false,
  onAnalyzed,
  canAnalyze = true,
}: {
  profileId: string;
  jobId: string;
  latestAnalysis?: ShownAnalysis | null;
  /** The saved analyses could not be read: say so instead of "no analysis yet". */
  unavailable?: boolean;
  onAnalyzed?: (analysis: ShownAnalysis) => void;
  /** False for a closed or incompatible job: the saved analysis stays, no new one is offered. */
  canAnalyze?: boolean;
}) {
  // The card learns about the persisted analysis in the same transition as this panel.
  const [state, action, pending] = useActionState(
    async (previous: AiAnalysisActionState, formData: FormData) => {
      const next = await analyzeJobAction(previous, formData);
      if (next.status === 'success')
        onAnalyzed?.({ ...next.analysis, stale: false, staleReason: null });
      return next;
    },
    initialAiAnalysisActionState,
  );
  const displayed =
    state.status === 'success' && (!onAnalyzed || !latestAnalysis)
      ? { ...state.analysis, stale: false, staleReason: null }
      : latestAnalysis;
  const olderContract = displayed?.staleReason === 'contract';
  return (
    <Surface className="mt-4 p-4 [overflow-wrap:anywhere]" aria-labelledby={`ai-${jobId}`}>
      <h3 id={`ai-${jobId}`} className="font-semibold">
        Análise manual com Gemini
      </h3>
      <p className="mt-1 text-sm">
        Análise assistida por Gemini — revise antes de decidir candidatar-se.
      </p>
      {displayed?.stale && (
        <p role="status" className="mt-3 text-sm text-warning-fg">
          {olderContract
            ? 'Esta análise foi gerada pela versão anterior da análise e pode estar em inglês. Ela continua salva no histórico; para uma nova em português, use “Reanalisar em português”.'
            : 'Esta análise está desatualizada porque o perfil ou a vaga mudou após o salvamento.'}
        </p>
      )}
      {!displayed && unavailable && (
        <p role="status" className="mt-3 text-sm text-warning-fg">
          Não foi possível ler as análises salvas desta vaga agora. Recarregue a página para tentar
          de novo; uma nova análise continua disponível.
        </p>
      )}
      {displayed && (
        <div className="mt-3 text-sm">
          <p className="text-base font-semibold">
            {recommendationLabels[displayed.analysis.recommendation]} · confiança{' '}
            {confidenceLabels[displayed.analysis.confidence]}
          </p>
          <p className="mt-1">{displayed.analysis.summary}</p>
          <p role="status" className="mt-2 text-fg-muted">
            Análise salva: {displayed.stale ? 'desatualizada' : 'atual'}.
          </p>
          <p className="text-fg-muted">
            Pontuação determinística: {displayed.analysis.deterministicAssessment.score}/100
          </p>
        </div>
      )}
      {canAnalyze && (
        <form action={action} className="mt-3">
          <input type="hidden" name="profileId" value={profileId} />
          <input type="hidden" name="jobId" value={jobId} />
          <Button type="submit" disabled={pending} aria-busy={pending || undefined}>
            <PendingLabel pending={pending} pendingText="Analisando com Gemini…">
              {olderContract
                ? 'Reanalisar em português'
                : displayed
                  ? 'Reanalisar com Gemini'
                  : 'Analisar com Gemini'}
            </PendingLabel>
          </Button>
        </form>
      )}
      {state.status === 'error' && (
        <p role="alert" className="mt-3 text-sm text-danger-fg">
          {state.message}
        </p>
      )}
      {displayed && (
        <div className="mt-2 divide-y divide-line">
          <Section title="Pontos fortes">
            <List
              items={displayed.analysis.strengths.map((item) => `${item.title}: ${item.evidence}`)}
              empty="Nenhum ponto forte apontado."
            />
          </Section>
          <Section title="Lacunas e riscos">
            <List
              items={[
                ...displayed.analysis.gaps.map(
                  (item) =>
                    `${item.title} (${confidenceLabels[item.severity]}): ${item.explanation}`,
                ),
                ...displayed.analysis.risks,
              ]}
              empty="Nenhuma lacuna ou risco apontado."
            />
          </Section>
          <Section title="Preparação para entrevista">
            <List items={displayed.analysis.interviewFocus} empty="Nenhum foco sugerido." />
          </Section>
          <details className="py-3 text-xs text-fg-muted">
            <summary className="cursor-pointer font-medium">Detalhes da análise</summary>
            <p className="mt-1">
              Compara o anúncio com os critérios do seu perfil. Seu currículo não é lido aqui.
            </p>
            <p>Analisada em: {new Date(displayed.createdAt).toLocaleString('pt-BR')}</p>
            <p>
              Provedor/modelo: {displayed.provider} / {displayed.model}
            </p>
          </details>
        </div>
      )}
    </Surface>
  );
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="py-3">
      <h4 className="text-sm font-semibold">{title}</h4>
      {children}
    </section>
  );
}
function List({ items, empty }: { items: string[]; empty: string }) {
  if (!items.length) return <p className="mt-1 text-sm text-fg-muted">{empty}</p>;
  return (
    <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}
