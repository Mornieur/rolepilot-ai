'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Badge, Button, Card, EmptyState } from '@/components/feitoza-ui';
import { primaryLink, textLink } from '@/components/button-styles';
import type { DeterministicJobEvaluation, EvaluationReason } from '@/features/job-evaluation/types';
import { AiAnalysisCard } from '@/features/ai-job-analysis/components/ai-analysis-card';
import { isPostOnlyJob } from '@/features/manual-jobs/linkedin';
import { JobStatusControls } from '@/features/job-actions/components/job-status-controls';
import type { JobUserStatus } from '@/types/domain';
import type { PersistedAiJobAnalysis } from '@/features/ai-job-analysis/types';
import { countPrimaryRejections } from '@/features/job-evaluation/evaluate';

function warningReasons(reasons: EvaluationReason[]) {
  return reasons.filter(
    (reason) =>
      reason.outcome === 'fail' ||
      reason.code === 'required-partial' ||
      (['seniority', 'location'].includes(reason.code) && reason.message.includes('diferente')),
  );
}

const decisionLabels: Record<JobUserStatus, string> = {
  new: 'sem decisão',
  saved: 'salva',
  ignored: 'ignorada',
  applied: 'candidatada',
  rejected: 'não tenho interesse',
};

type EvaluationAnalysis = PersistedAiJobAnalysis & {
  stale: boolean;
  staleReason?: 'contract' | 'data' | null;
};

type DecisionState = { kind: 'known'; status: JobUserStatus } | { kind: 'unavailable' | 'unknown' };

function AiState({
  analysis,
  unavailable,
}: {
  analysis?: EvaluationAnalysis;
  unavailable: boolean;
}) {
  if (unavailable) return <span>Análise anterior indisponível</span>;
  if (!analysis) return <span>Análise por IA: ainda não analisada</span>;
  if (analysis.staleReason === 'contract')
    return <span>Análise por IA: versão anterior (pode estar em inglês)</span>;
  return <span>Análise por IA: {analysis.stale ? 'desatualizada' : 'atual'}</span>;
}

function JobCard({
  result,
  decision: initialDecision,
  analysis: initialAnalysis,
  analysesUnavailable,
  companyName,
}: {
  result: DeterministicJobEvaluation;
  decision: DecisionState;
  analysis?: EvaluationAnalysis;
  analysesUnavailable: boolean;
  companyName?: string;
}) {
  // One state per card, changed only by server answers: the badges, the decision controls and
  // the Gemini panel always show the same persisted decision and analysis.
  const [decision, setDecision] = useState<DecisionState>(initialDecision);
  const [analysis, setAnalysis] = useState<EvaluationAnalysis | undefined>(initialAnalysis);
  // New server data (a new evaluation of the same profile) replaces the card's state.
  const serverState = `${initialDecision.kind}:${initialDecision.kind === 'known' ? initialDecision.status : ''}|${initialAnalysis?.id ?? ''}:${initialAnalysis?.stale ?? ''}`;
  const [seenServerState, setSeenServerState] = useState(serverState);
  if (seenServerState !== serverState) {
    setSeenServerState(serverState);
    setDecision(initialDecision);
    setAnalysis(initialAnalysis);
  }
  const closed = result.job.isActive === false;
  const verifying = !closed && (result.job.missingSuccessfulRuns ?? 0) > 0;
  const warnings = warningReasons(result.reasons);
  const opportunityHref = `/opportunities/${encodeURIComponent(result.job.id)}?profileId=${encodeURIComponent(result.profileId)}`;
  const openJob = (
    <Link href={opportunityHref} className={primaryLink}>
      Ver vaga
    </Link>
  );
  const detailsId = `deterministic-details-${result.job.id}`;
  return (
    <article>
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h3 className="break-words text-lg font-semibold">
              <Link
                href={opportunityHref}
                className="rounded-sm underline-offset-4 hover:underline focus-ring"
              >
                {result.job.title}
              </Link>
            </h3>
            <p className="mt-1 text-sm text-fg-muted">
              {companyName ?? 'Empresa não identificada'} ·{' '}
              {result.job.location ?? 'Localização não informada'}
            </p>
          </div>
          <Badge variant={result.eligible && !closed ? 'success' : 'neutral'}>
            Pontuação: {result.score}/100{closed ? ' (nota com os dados salvos)' : ''}
          </Badge>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-sm" aria-label="Estado da oportunidade">
          {closed && <Badge variant="warning">Encerrada na fonte</Badge>}
          {isPostOnlyJob(result.job) && (
            <Badge variant="warning">Disponibilidade a confirmar</Badge>
          )}
          {verifying && (
            <Badge
              variant="warning"
              title="Ainda aberta, mas não apareceu na última coleta completa. Ela é encerrada se faltar em 3 coletas completas seguidas, ou volta ao normal se reaparecer."
            >
              Em verificação: ausente da última coleta completa
            </Badge>
          )}
          {decision.kind === 'known' ? (
            <Badge variant={decision.status === 'new' ? 'neutral' : 'primary'}>
              Decisão: {decisionLabels[decision.status]}
            </Badge>
          ) : (
            <Badge variant="warning">
              {decision.kind === 'unavailable' ? 'Decisão indisponível' : 'Decisão desconhecida'}
            </Badge>
          )}
          <Badge
            variant={
              analysis?.stale || (!analysis && analysesUnavailable)
                ? 'warning'
                : analysis
                  ? 'info'
                  : 'neutral'
            }
          >
            <AiState analysis={analysis} unavailable={!analysis && analysesUnavailable} />
          </Badge>
        </div>
        {warnings.length > 0 && (
          <section
            className="mt-3 border-l-4 border-warning-line pl-3"
            aria-label="Atenção necessária"
          >
            <h4 className="text-sm font-semibold">Atenção antes de decidir</h4>
            <ul className="mt-1 space-y-1 text-sm">
              {warnings.map((reason) => (
                <li key={reason.code}>{reason.message}</li>
              ))}
            </ul>
          </section>
        )}
        <details id={detailsId} className="mt-4 text-sm">
          <summary className="cursor-pointer rounded-sm font-medium hover:text-link focus-ring">
            Como a nota foi calculada
          </summary>
          <ul className="mt-2 space-y-1">
            {result.reasons.map((reason) => (
              <li key={reason.code} className="break-words">
                <span className="font-medium">
                  {reason.outcome === 'pass'
                    ? 'Compatível'
                    : reason.outcome === 'fail'
                      ? 'Incompatível'
                      : 'Verificar'}
                  :
                </span>{' '}
                {reason.message}
              </li>
            ))}
          </ul>
        </details>
        {(closed || decision.kind !== 'known') && <div className="mt-4">{openJob}</div>}
        {closed ? (
          <p className="mt-3 text-sm text-fg-muted">
            Esta vaga foi encerrada na fonte: fica só como histórico, sem candidatura nem análise
            nova.
          </p>
        ) : decision.kind === 'known' ? (
          <JobStatusControls
            profileId={result.profileId}
            jobId={result.job.id}
            currentStatus={decision.status}
            onChange={(status) => setDecision({ kind: 'known', status })}
            variant="compact"
            lead={openJob}
          />
        ) : (
          <p className="mt-3 text-sm text-fg-muted">
            Os controles de decisão voltam quando a decisão desta vaga puder ser lida.
          </p>
        )}
        {closed ? null : result.eligible ? (
          <details className="mt-4">
            <summary className="cursor-pointer rounded-sm text-sm font-medium hover:text-link focus-ring">
              Ver análise com Gemini
            </summary>
            <AiAnalysisCard
              profileId={result.profileId}
              jobId={result.job.id}
              latestAnalysis={analysis}
              unavailable={!analysis && analysesUnavailable}
              onAnalyzed={setAnalysis}
            />
          </details>
        ) : (
          <p className="mt-3 text-sm text-fg-muted">
            A análise manual do Gemini fica disponível somente para oportunidades compatíveis.
          </p>
        )}
        <a
          href={result.job.originalUrl}
          target="_blank"
          rel="noreferrer"
          className={`mt-4 inline-block text-sm ${textLink}`}
        >
          Ver anúncio original <span className="sr-only">(abre em nova aba)</span>
        </a>
      </Card>
    </article>
  );
}

export function EvaluationResults({
  results,
  statuses = {},
  decisionsUnavailable = false,
  unknownJobIds = [],
  latestAnalyses = {},
  analysesUnavailable = false,
  companyNames = {},
  profileId,
  closedCount = 0,
  includeClosed = false,
}: {
  results: DeterministicJobEvaluation[];
  statuses?: Record<string, JobUserStatus>;
  /** The decisions read failed: never present a job as "sem decisão" in that case. */
  decisionsUnavailable?: boolean;
  /** Jobs whose stored decision is not recognised. */
  unknownJobIds?: string[];
  latestAnalyses?: Record<string, EvaluationAnalysis>;
  analysesUnavailable?: boolean;
  companyNames?: Record<string, string>;
  profileId?: string;
  /** Closed jobs of the profile's universe, counted even when not listed. */
  closedCount?: number;
  includeClosed?: boolean;
}) {
  const [showRejected, setShowRejected] = useState(false);
  const isClosed = (result: DeterministicJobEvaluation) => result.job.isActive === false;
  const activeResults = results.filter((result) => !isClosed(result));
  const closedResults = results.filter(isClosed);
  const eligibleResults = activeResults.filter((result) => result.eligible);
  const rejectedResults = activeResults.filter((result) => !result.eligible);
  const unknown = new Set(unknownJobIds);
  const decisionOf = (jobId: string): DecisionState =>
    decisionsUnavailable
      ? { kind: 'unavailable' }
      : unknown.has(jobId)
        ? { kind: 'unknown' }
        : { kind: 'known', status: statuses[jobId] ?? 'new' };
  const owner = profileId ?? results[0]?.profileId;
  const toggleHref = owner
    ? `/jobs/evaluate?profileId=${encodeURIComponent(owner)}${includeClosed ? '' : '&closed=1#closed-jobs-heading'}`
    : null;
  const nameOf = (result: DeterministicJobEvaluation) =>
    result.job.companyName ??
    (result.job.targetCompanyId ? companyNames[result.job.targetCompanyId] : undefined);
  // Each discarded job counts once, under its main reason, so the numbers add up to the discards.
  const rejectionReasons = countPrimaryRejections(rejectedResults);
  return (
    <section className="mt-8" aria-live="polite" aria-labelledby="evaluation-results-heading">
      <h2 id="evaluation-results-heading" className="text-xl font-semibold">
        Resultados da avaliação
      </h2>
      <p className="mt-1 text-fg-muted">
        {activeResults.length}{' '}
        {activeResults.length === 1 ? 'vaga ativa avaliada' : 'vagas ativas avaliadas'} ·{' '}
        {eligibleResults.length} {eligibleResults.length === 1 ? 'compatível' : 'compatíveis'} ·{' '}
        {rejectedResults.length} {rejectedResults.length === 1 ? 'descartada' : 'descartadas'} ·{' '}
        {closedCount} {closedCount === 1 ? 'encerrada' : 'encerradas'}{' '}
        {includeClosed ? 'listadas à parte' : 'fora da lista'}
      </p>
      {toggleHref && (closedCount > 0 || includeClosed) && (
        <Link
          href={toggleHref}
          className="mt-2 inline-block text-sm rounded-sm font-medium text-link underline underline-offset-4 transition-colors duration-150 hover:text-primary-hover focus-ring"
        >
          {includeClosed ? 'Ocultar encerradas' : 'Mostrar encerradas'}
        </Link>
      )}
      {rejectionReasons.length > 0 && (
        <p className="mt-2 text-sm text-fg-muted">
          Motivo principal de descarte (cada vaga conta uma vez):{' '}
          {rejectionReasons.map(({ label, count }) => `${label} (${count})`).join(' · ')}
        </p>
      )}
      {results.length === 0 ? (
        <EmptyState
          className="mt-4"
          title={
            closedCount > 0
              ? 'Não há vagas ativas para avaliar'
              : 'Não há vagas salvas para avaliar'
          }
        />
      ) : (
        <>
          <section className="mt-6" aria-labelledby="eligible-jobs-heading">
            <h3 id="eligible-jobs-heading" className="text-lg font-semibold">
              {eligibleResults.length}{' '}
              {eligibleResults.length === 1
                ? 'oportunidade compatível'
                : 'oportunidades compatíveis'}
            </h3>
            <p className="mt-1 text-sm text-fg-muted">
              Abra a vaga para analisar, pesquisar a empresa e gerar o currículo.
            </p>
            {eligibleResults.length === 0 ? (
              <EmptyState
                className="mt-4"
                title="Nenhuma oportunidade compatível agora"
                description="As vagas coletadas continuam disponíveis nos detalhes de descarte para diagnóstico das regras."
              />
            ) : (
              <div className="mt-4 space-y-4">
                {eligibleResults.map((result) => (
                  <JobCard
                    key={`${result.profileId}:${result.job.id}`}
                    result={result}
                    decision={decisionOf(result.job.id)}
                    analysis={latestAnalyses[result.job.id]}
                    analysesUnavailable={analysesUnavailable}
                    companyName={nameOf(result)}
                  />
                ))}
              </div>
            )}
          </section>
          {rejectedResults.length > 0 && (
            <section className="mt-8" aria-labelledby="rejected-jobs-heading">
              <h3 id="rejected-jobs-heading" className="text-lg font-semibold">
                Diagnóstico de vagas descartadas
              </h3>
              <p className="mt-1 text-sm text-fg-muted">
                Use esta lista para validar as regras, sem misturá-la ao fluxo principal.
              </p>
              <Button
                type="button"
                variant="secondary"
                className="mt-3"
                aria-expanded={showRejected}
                aria-controls="rejected-jobs"
                onClick={() => setShowRejected((value) => !value)}
              >
                {showRejected
                  ? 'Ocultar vagas descartadas'
                  : `Ver ${rejectedResults.length} ${rejectedResults.length === 1 ? 'vaga descartada' : 'vagas descartadas'}`}
              </Button>
              {showRejected && (
                <div id="rejected-jobs" className="mt-4 space-y-4">
                  {rejectedResults.map((result) => (
                    <JobCard
                      key={result.job.id}
                      result={result}
                      decision={decisionOf(result.job.id)}
                      analysesUnavailable={analysesUnavailable}
                      companyName={nameOf(result)}
                    />
                  ))}
                </div>
              )}
            </section>
          )}
          {closedResults.length > 0 && (
            <section className="mt-8" aria-labelledby="closed-jobs-heading">
              <h3 id="closed-jobs-heading" className="text-lg font-semibold">
                Vagas encerradas na fonte
              </h3>
              <p className="mt-1 text-sm text-fg-muted">
                Histórico: não entram nas contagens nem na lista de candidatura.
              </p>
              <div className="mt-4 space-y-4">
                {closedResults.map((result) => (
                  <JobCard
                    key={`${result.profileId}:${result.job.id}`}
                    result={result}
                    decision={decisionOf(result.job.id)}
                    analysesUnavailable={false}
                    companyName={nameOf(result)}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </section>
  );
}
