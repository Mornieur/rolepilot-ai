import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const dependencies = vi.hoisted(() => ({
  user: vi.fn(),
  profiles: vi.fn(),
  companies: vi.fn(),
  client: vi.fn(),
  evaluation: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/features/auth/server/auth', () => ({ requirePageUser: dependencies.user }));
vi.mock('@/features/auth/server/user-client', () => ({
  getSupabaseUserClient: dependencies.client,
}));
vi.mock('@/features/profiles/server/load-profiles', () => ({
  loadCandidateProfiles: dependencies.profiles,
}));
vi.mock('@/features/companies/server/load-companies', () => ({
  loadTargetCompanies: dependencies.companies,
}));
vi.mock('@/features/job-evaluation/load-evaluation', () => ({
  loadEvaluation: dependencies.evaluation,
}));
vi.mock('@/features/job-evaluation/components/evaluation-results', () => ({
  EvaluationResults: (props: {
    decisionsUnavailable: boolean;
    analysesUnavailable: boolean;
    includeClosed: boolean;
    closedCount: number;
  }) => (
    <p>
      resultados dec={String(props.decisionsUnavailable)} ana={String(props.analysesUnavailable)}{' '}
      closed={String(props.includeClosed)}/{props.closedCount}
    </p>
  ),
}));

import EvaluateJobsPage from './page';

const profile = { id: 'p1', name: 'Maria' };
const failure = {
  operation: 'carregar decisões',
  code: '57014',
  reference: 'r1',
  kind: 'transient',
};
const ranking = { ok: true, data: { results: [], closedCount: 3, includeClosed: false } };

describe('EvaluateJobsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dependencies.user.mockResolvedValue({ id: 'u', role: 'user' });
    dependencies.profiles.mockResolvedValue({ profiles: [profile], error: null });
    dependencies.companies.mockResolvedValue({ companies: [], error: null });
    dependencies.client.mockResolvedValue('client');
  });
  const renderPage = async (searchParams: { profileId?: string; closed?: string }) =>
    render(await EvaluateJobsPage({ searchParams: Promise.resolve(searchParams) }));

  it('uses the user client and passes closed=1 as includeClosed', async () => {
    dependencies.evaluation.mockResolvedValue({
      ranking,
      decisions: { ok: true, data: { statuses: {}, unknownJobIds: [] } },
      analyses: { ok: true, data: {} },
    });
    await renderPage({ profileId: 'p1', closed: '1' });
    expect(dependencies.evaluation).toHaveBeenCalledWith(profile, {
      includeClosed: true,
      client: 'client',
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps the ranking and names the unavailable decisions and analyses', async () => {
    dependencies.evaluation.mockResolvedValue({
      ranking,
      decisions: { ok: false, failure },
      analyses: { ok: false, failure: { ...failure, operation: 'carregar análises anteriores' } },
    });
    await renderPage({ profileId: 'p1' });
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    expect(
      screen.getByText(
        /Decisões indisponíveis — as vagas aparecem sem a sua decisão até recarregar/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/Análises anteriores indisponíveis/)).toBeInTheDocument();
    expect(screen.getByText(/dec=true ana=true/)).toBeInTheDocument();
    expect(dependencies.evaluation).toHaveBeenCalledWith(profile, {
      includeClosed: false,
      client: 'client',
    });
  });

  it('shows the failure in the results region only when the ranking failed', async () => {
    dependencies.evaluation.mockResolvedValue({
      ranking: { ok: false, failure: { ...failure, operation: 'avaliar vagas', kind: 'error' } },
      decisions: null,
      analyses: null,
    });
    await renderPage({ profileId: 'p1' });
    expect(screen.getByRole('alert')).toHaveTextContent('Algo deu errado ao carregar a avaliação');
    expect(screen.queryByText(/resultados/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Perfil')).toBeInTheDocument();
  });
});
