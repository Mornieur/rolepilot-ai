import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { PersistedAiJobAnalysis } from '@/features/ai-job-analysis/types';
import type { DeterministicJobEvaluation } from '@/features/job-evaluation/types';

// Only the server actions are replaced: the card, its badges, the decision controls and the
// Gemini panel are the real components.
const server = vi.hoisted(() => ({ analyze: vi.fn(), save: vi.fn(), undo: vi.fn() }));
vi.mock('@/features/ai-job-analysis/actions', () => ({ analyzeJobAction: server.analyze }));
vi.mock('@/features/job-actions/actions', () => ({
  saveJobStatusAction: server.save,
  undoJobStatusAction: server.undo,
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { EvaluationResults } from './evaluation-results';

const job: DeterministicJobEvaluation = {
  profileId: '11111111-1111-4111-8111-111111111111',
  eligible: true,
  status: 'eligible',
  evaluatedAt: '2026-12-13T00:00:00Z',
  score: 85,
  job: {
    id: '22222222-2222-4222-8222-222222222222',
    provider: 'greenhouse',
    targetCompanyId: 'company-1',
    externalId: 'ext-1',
    title: 'Pessoa desenvolvedora Front-end',
    location: 'Remoto',
    descriptionText: null,
    originalUrl: 'https://example.test/1',
    sourceUpdatedAt: null,
    language: null,
    departments: [],
    offices: [],
    firstSeenAt: '2026-12-01T00:00:00Z',
    lastSeenAt: '2026-12-01T00:00:00Z',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
  reasons: [{ code: 'title', outcome: 'pass', message: 'Cargo-alvo compatível.' }],
  matchedKeywords: [],
  matchedRequiredKeywords: [],
  matchedPreferredKeywords: [],
  excludedKeywordMatches: [],
  titleMatch: { matched: true, matchedTerms: [] },
  seniorityMatch: { matched: null, detectedSeniorities: [] },
  locationMatch: { matched: null, matchedTerms: [] },
  workModelMatch: { matched: null, detectedModels: [] },
};

const persisted: PersistedAiJobAnalysis = {
  id: 'analysis-1',
  profileId: job.profileId,
  jobId: job.job.id,
  provider: 'gemini',
  model: 'fake-model',
  schemaVersion: 'v2',
  analysis: {
    recommendation: 'apply',
    confidence: 'high',
    summary: 'Boa aderência ao perfil.',
    strengths: [{ title: 'React', evidence: 'Experiência com React.' }],
    gaps: [],
    risks: [],
    interviewFocus: [],
    deterministicAssessment: { score: 85, eligible: true },
  },
  latencyMs: 10,
  inputTokens: null,
  outputTokens: null,
  totalTokens: null,
  inputFingerprint: 'fp',
  createdAt: '2026-12-13T10:00:00Z',
};

const card = () => screen.getByRole('article');
const stateBadges = () => within(card()).getByLabelText('Estado da oportunidade');

describe('evaluation card state', () => {
  beforeEach(() => {
    server.analyze.mockReset();
    server.save.mockReset();
    server.undo.mockReset();
  });

  it('shows the same analysis in the badge and in the panel right after analysing', async () => {
    server.analyze.mockResolvedValue({ status: 'success', analysis: persisted });
    render(<EvaluationResults results={[job]} statuses={{}} />);
    expect(stateBadges()).toHaveTextContent('Análise por IA: ainda não analisada');

    fireEvent.click(within(card()).getByText('Abrir análise manual do Gemini'));
    fireEvent.click(within(card()).getByRole('button', { name: 'Analisar com Gemini' }));

    await waitFor(() =>
      expect(within(card()).getByText('Análise salva: atual.')).toBeInTheDocument(),
    );
    // Before the fix the badge kept "ainda não analisada" next to "Análise salva: atual".
    expect(stateBadges()).toHaveTextContent('Análise por IA: atual');
    expect(stateBadges()).not.toHaveTextContent('ainda não analisada');
    expect(
      await within(card()).findByRole('button', { name: 'Reanalisar com Gemini' }),
    ).toBeEnabled();
  });

  it('keeps the badge unchanged when the analysis fails', async () => {
    server.analyze.mockResolvedValue({ status: 'error', message: 'Gemini indisponível.' });
    render(<EvaluationResults results={[job]} statuses={{}} />);
    fireEvent.click(within(card()).getByText('Abrir análise manual do Gemini'));
    fireEvent.click(within(card()).getByRole('button', { name: 'Analisar com Gemini' }));
    expect(await within(card()).findByRole('alert')).toHaveTextContent('Gemini indisponível.');
    expect(stateBadges()).toHaveTextContent('Análise por IA: ainda não analisada');
    expect(within(card()).queryByText(/Análise salva/)).not.toBeInTheDocument();
  });

  it('says the saved analyses are unavailable in the badge and in the panel', () => {
    render(<EvaluationResults results={[job]} statuses={{}} analysesUnavailable />);
    expect(stateBadges()).toHaveTextContent('Análise anterior indisponível');
    fireEvent.click(within(card()).getByText('Abrir análise manual do Gemini'));
    expect(
      within(card()).getByText(/Não foi possível ler as análises salvas desta vaga agora/),
    ).toBeInTheDocument();
    expect(stateBadges()).not.toHaveTextContent('ainda não analisada');
  });

  it('moves the decision badge with the persisted decision, and back on undo', async () => {
    server.save.mockResolvedValue({ status: 'success', current: 'saved', message: 'Ok.' });
    server.undo.mockResolvedValue({ status: 'success', current: 'new', message: 'Removida.' });
    render(<EvaluationResults results={[job]} statuses={{}} />);
    expect(stateBadges()).toHaveTextContent('Decisão: sem decisão');

    fireEvent.click(within(card()).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(stateBadges()).toHaveTextContent('Decisão: salva'));

    fireEvent.click(within(card()).getByRole('button', { name: 'Remover dos salvos' }));
    await waitFor(() => expect(stateBadges()).toHaveTextContent('Decisão: sem decisão'));
  });
});
