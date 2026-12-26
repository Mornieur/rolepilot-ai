import type { ReactNode } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { DeterministicJobEvaluation } from '@/features/job-evaluation/types';

vi.mock('@/features/ai-job-analysis/components/ai-analysis-card', () => ({
  AiAnalysisCard: () => <p>Análise manual do Gemini carregada</p>,
}));
vi.mock('@/features/job-actions/components/job-status-controls', () => ({
  JobStatusControls: ({ currentStatus, lead }: { currentStatus: string; lead?: ReactNode }) => (
    <>
      {lead}
      <p role="status">Decisão carregada: {currentStatus}</p>
    </>
  ),
}));

import { EvaluationResults } from './evaluation-results';

const result = (
  id: string,
  eligible: boolean,
  reasons: DeterministicJobEvaluation['reasons'] = [
    { code: 'title', outcome: 'pass', message: 'Cargo-alvo compatível.' },
    {
      code: 'required-partial',
      outcome: 'neutral',
      message: 'Uma skill obrigatória não foi encontrada; verifique manualmente.',
    },
    { code: 'location', outcome: 'pass', message: 'Localização compatível.' },
  ],
): DeterministicJobEvaluation => ({
  profileId: 'profile-1',
  eligible,
  status: eligible ? 'eligible' : 'rejected',
  evaluatedAt: '2026-08-06T00:00:00Z',
  score: eligible ? 85 : 20,
  job: {
    id,
    provider: 'greenhouse',
    targetCompanyId: 'company-1',
    externalId: id,
    title: eligible ? 'Pessoa desenvolvedora Front-end' : 'Pessoa analista de dados',
    location: 'Remoto',
    descriptionText: null,
    originalUrl: `https://example.test/${id}`,
    sourceUpdatedAt: null,
    language: null,
    departments: [],
    offices: [],
    firstSeenAt: '2026-08-01T00:00:00Z',
    lastSeenAt: '2026-08-01T00:00:00Z',
    createdAt: '2026-08-01T00:00:00Z',
    updatedAt: '2026-08-01T00:00:00Z',
  },
  reasons,
  matchedKeywords: [],
  matchedRequiredKeywords: [],
  matchedPreferredKeywords: [],
  excludedKeywordMatches: [],
  titleMatch: { matched: eligible, matchedTerms: [] },
  seniorityMatch: { matched: null, detectedSeniorities: [] },
  locationMatch: { matched: null, matchedTerms: [] },
  workModelMatch: { matched: null, detectedModels: [] },
});

describe('EvaluationResults', () => {
  it('prioritizes compact compatible opportunities and keeps rejected jobs out of the main flow', () => {
    render(
      <EvaluationResults
        results={[
          result('eligible-job', true),
          result('rejected-job', false, [
            { code: 'title', outcome: 'fail', message: 'Cargo distante do perfil.' },
          ]),
        ]}
        statuses={{ 'eligible-job': 'saved' }}
        companyNames={{ 'company-1': 'Wellhub' }}
      />,
    );
    expect(screen.getByRole('heading', { name: '1 oportunidade compatível' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Pessoa desenvolvedora Front-end' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Wellhub · Remoto')).toBeInTheDocument();
    expect(screen.getByText('Decisão: salva')).toBeInTheDocument();
    expect(screen.getByText('Análise por IA: ainda não analisada')).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Pessoa analista de dados' }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver 1 vaga descartada' }));
    expect(screen.getByRole('heading', { name: 'Pessoa analista de dados' })).toBeInTheDocument();
  });

  it('leads each job to its page, where the research and the résumé are', () => {
    render(<EvaluationResults results={[result('job-1', true)]} />);
    expect(screen.getByRole('link', { name: 'Ver vaga' })).toHaveAttribute(
      'href',
      '/opportunities/job-1?profileId=profile-1',
    );
  });

  it('makes warnings more prominent while keeping normal passes in an accessible disclosure', () => {
    render(<EvaluationResults results={[result('eligible-job', true)]} />);
    const warning = screen.getByLabelText('Atenção necessária');
    expect(warning).toHaveClass('border-warning-line');
    expect(warning).toHaveTextContent('Uma skill obrigatória não foi encontrada');
    expect(screen.getByText('Como a nota foi calculada')).toBeInTheDocument();
    expect(screen.getByText('Cargo-alvo compatível.')).not.toBeVisible();
    fireEvent.click(screen.getByText('Como a nota foi calculada'));
    expect(screen.getByText('Cargo-alvo compatível.')).toBeVisible();
  });

  it('uses Portuguese primary labels and renders current and stale AI states', () => {
    const analysis = {
      id: 'analysis-1',
      profileId: 'profile-1',
      jobId: 'eligible-job',
      provider: 'gemini' as const,
      model: 'gemini-2.5-flash-lite',
      schemaVersion: '1',
      createdAt: '2026-08-09T12:00:00.000Z',
      inputFingerprint: 'current',
      latencyMs: 10,
      inputTokens: 5,
      outputTokens: 6,
      totalTokens: 11,
      analysis: {
        recommendation: 'apply' as const,
        confidence: 'high' as const,
        summary: 'Resumo',
        strengths: [],
        gaps: [],
        risks: [],
        interviewFocus: [],
        deterministicAssessment: { score: 80, eligible: true as const },
      },
      stale: true,
    };
    render(
      <EvaluationResults
        results={[result('eligible-job', true)]}
        statuses={{ 'eligible-job': 'applied' }}
        latestAnalyses={{ 'eligible-job': analysis }}
      />,
    );
    expect(screen.getByText('Resultados da avaliação')).toBeInTheDocument();
    expect(screen.getByText('Decisão: candidatada')).toBeInTheDocument();
    expect(screen.getByText('Análise por IA: desatualizada')).toBeInTheDocument();
    expect(screen.getByText('Ver análise com Gemini')).toBeInTheDocument();
  });

  it('explains a zero-compatible result without hiding diagnostics', () => {
    render(
      <EvaluationResults
        results={[
          result('rejected-job', false, [
            {
              code: 'work-model',
              outcome: 'fail',
              message: 'Modelo de trabalho incompatível com o perfil.',
            },
          ]),
        ]}
      />,
    );
    expect(screen.getByText('Nenhuma oportunidade compatível agora')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver 1 vaga descartada' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  const withJob = (
    base: DeterministicJobEvaluation,
    job: Partial<DeterministicJobEvaluation['job']>,
  ): DeterministicJobEvaluation => ({ ...base, job: { ...base.job, ...job } });

  it('never says "sem decisão" when decisions failed or the stored decision is unknown', () => {
    const { rerender } = render(
      <EvaluationResults results={[result('a', true)]} decisionsUnavailable />,
    );
    expect(screen.getByText('Decisão indisponível')).toBeInTheDocument();
    expect(screen.queryByText(/sem decisão/)).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    rerender(<EvaluationResults results={[result('a', true)]} unknownJobIds={['a']} />);
    expect(screen.getByText('Decisão desconhecida')).toBeInTheDocument();
    expect(screen.queryByText(/sem decisão/)).not.toBeInTheDocument();
    rerender(<EvaluationResults results={[result('a', true)]} />);
    expect(screen.getByText('Decisão: sem decisão')).toBeInTheDocument();
  });

  it('shows "Análise anterior indisponível" instead of "não analisada" when analyses failed', () => {
    render(<EvaluationResults results={[result('a', true)]} analysesUnavailable />);
    expect(screen.getByText('Análise anterior indisponível')).toBeInTheDocument();
    expect(screen.queryByText(/não analisada/)).not.toBeInTheDocument();
  });

  it('counts only active jobs, offers "Mostrar encerradas" and keeps the profile', () => {
    render(
      <EvaluationResults
        results={[result('a', true), result('b', false)]}
        profileId="profile 1"
        closedCount={2}
      />,
    );
    expect(
      screen.getByText(
        '2 vagas ativas avaliadas · 1 compatível · 1 descartada · 2 encerradas fora da lista',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mostrar encerradas' })).toHaveAttribute(
      'href',
      '/jobs/evaluate?profileId=profile%201&closed=1#closed-jobs-heading',
    );
    expect(screen.queryByText('Encerrada na fonte')).not.toBeInTheDocument();
  });

  it('lists closed jobs apart as history, without candidature actions or AI analysis', () => {
    const closed = withJob(result('c', true), { isActive: false });
    render(
      <EvaluationResults
        results={[result('a', true), closed]}
        closedCount={1}
        includeClosed
        profileId="profile-1"
      />,
    );
    expect(screen.getByRole('link', { name: 'Ocultar encerradas' })).toHaveAttribute(
      'href',
      '/jobs/evaluate?profileId=profile-1',
    );
    expect(screen.getByRole('heading', { name: '1 oportunidade compatível' })).toBeInTheDocument();
    const history = screen.getByRole('region', { name: 'Vagas encerradas na fonte' });
    expect(within(history).getByText('Encerrada na fonte')).toBeInTheDocument();
    expect(within(history).getByText(/nota com os dados salvos/)).toBeInTheDocument();
    expect(within(history).queryByRole('status')).not.toBeInTheDocument();
    expect(within(history).queryByText(/análise manual do Gemini/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Recomendada para candidatura/)).not.toBeInTheDocument();
  });

  it('flags active jobs missing from the last complete collection', () => {
    render(
      <EvaluationResults
        results={[withJob(result('a', true), { isActive: true, missingSuccessfulRuns: 1 })]}
      />,
    );
    expect(
      screen.getByText('Em verificação: ausente da última coleta completa'),
    ).toBeInTheDocument();
  });
});

describe('EvaluationResults staleness wording', () => {
  const base = {
    id: 'an',
    profileId: 'profile-1',
    jobId: 'e',
    provider: 'gemini' as const,
    model: 'm',
    schemaVersion: '1',
    createdAt: '2026-08-09T12:00:00.000Z',
    inputFingerprint: 'x',
    latencyMs: 1,
    inputTokens: 1,
    outputTokens: 1,
    totalTokens: 2,
    analysis: {
      recommendation: 'apply' as const,
      confidence: 'high' as const,
      summary: 's',
      strengths: [],
      gaps: [],
      risks: [],
      interviewFocus: [],
      deterministicAssessment: { score: 80, eligible: true as const },
    },
  };
  it.each([
    ['contract', true, 'Análise por IA: versão anterior (pode estar em inglês)'],
    ['data', true, 'Análise por IA: desatualizada'],
    [null, false, 'Análise por IA: atual'],
  ] as const)('shows %s', (staleReason, stale, text) => {
    render(
      <EvaluationResults
        results={[result('e', true)]}
        latestAnalyses={{ e: { ...base, stale, staleReason } }}
      />,
    );
    expect(screen.getByText(text)).toBeInTheDocument();
  });
});
