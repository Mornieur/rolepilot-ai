import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push }) }));

import { Dashboard, type DashboardProps } from './dashboard';
import type { HomeProfileSummary } from '@/features/home/server/load-home';
import type { SectionFailure } from '@/lib/diagnostics';
import type { CandidateProfile } from '@/types/domain';

const profile = (id: string, name: string): CandidateProfile => ({
  id,
  name,
  desiredRoles: ['Frontend Engineer'],
  acceptedSeniorities: ['senior'],
  requiredSkills: [],
  preferredSkills: [],
  excludedSkills: [],
  acceptedWorkModels: ['remote'],
  locations: ['Brazil'],
});
const profiles = [profile('p1', 'Frontend'), profile('p2', 'Dados')];

const summary = (over: Partial<HomeProfileSummary> = {}): HomeProfileSummary => ({
  activeJobs: 12,
  closedJobs: 4,
  activeAwaitingConfirmation: 0,
  inbox: { compatible: 7, new: 3, saved: 2, excellent: 1 },
  decisions: { saved: 5, applied: 1, ignored: 0, rejected: 6 },
  ...over,
});
const failure: SectionFailure = {
  operation: 'carregar o resumo do perfil',
  code: '57014',
  reference: 'ref12345',
  kind: 'transient',
};

const props = (over: Partial<DashboardProps> = {}): DashboardProps => ({
  profiles,
  summaries: {
    p1: { ok: true, data: summary() },
    p2: {
      ok: true,
      data: summary({
        activeJobs: 3,
        decisions: { saved: 0, applied: 0, ignored: 2, rejected: 4 },
      }),
    },
  },
  companies: { ok: true, data: { total: 2, enabled: 1 } },
  lastCollection: {
    ok: true,
    data: {
      lastFinished: { finishedAt: '2026-12-01T15:00:00Z', status: 'success', trigger: 'scheduled' },
    },
  },
  ...over,
});

const metric = (label: string, region?: HTMLElement) =>
  (region ? within(region) : screen).getByText(label).parentElement as HTMLElement;

describe('Dashboard', () => {
  it('shows only real numbers with explicit universes and links to the Caixa', () => {
    render(<Dashboard {...props()} />);
    expect(metric('Vagas ativas')).toHaveTextContent('12');
    expect(metric('Vagas ativas')).toHaveTextContent('abertas na fonte, visíveis a este perfil');
    expect(metric('Encerradas')).toHaveTextContent('4');
    expect(metric('Encerradas')).toHaveTextContent('fora das contagens');
    expect(metric('Compatíveis e ativas')).toHaveTextContent('7');
    expect(screen.getByText('Novas nas últimas 24 h')).toBeInTheDocument();
    expect(screen.getByText('Excelentes (nota 80+)')).toBeInTheDocument();
    expect(screen.getByText('Compatíveis e ativas').closest('a')).toHaveAttribute(
      'href',
      '/inbox?profileId=p1',
    );
    expect(screen.getByText('suas decisões em vagas ativas')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Avaliar vagas' })[0]).toHaveAttribute(
      'href',
      '/jobs/evaluate?profileId=p1',
    );
    // The four header shortcuts duplicated the menu and the sections' own actions.
    const header = screen.getByRole('heading', { level: 1 }).closest('header')!;
    expect(within(header).queryAllByRole('link')).toHaveLength(0);
    expect(screen.queryByRole('link', { name: 'Visão geral' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Gerenciar perfis' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Abrir Caixa' })).toHaveLength(1);
    expect(screen.queryByText(/em verificação/)).not.toBeInTheDocument();
  });

  it('switches every number with the profile', () => {
    render(<Dashboard {...props()} />);
    fireEvent.change(screen.getByLabelText('Perfil de candidatura'), { target: { value: 'p2' } });
    expect(metric('Vagas ativas')).toHaveTextContent('3');
    const decisions = screen.getByLabelText('Decisões sobre vagas');
    expect(metric('Ignoradas', decisions)).toHaveTextContent('2');
    expect(metric('Não tenho interesse', decisions)).toHaveTextContent('4');
  });

  it('opens on the profile from the address, as the Caixa does', () => {
    render(<Dashboard {...props({ selectedProfileId: 'p2' })} />);
    expect(screen.getByLabelText('Perfil de candidatura')).toHaveValue('p2');
    expect(metric('Vagas ativas')).toHaveTextContent('3');
  });

  it('loads a profile whose summary is not on the page by navigating to it', () => {
    push.mockClear();
    render(
      <Dashboard
        {...props({ summaries: { p1: { ok: true, data: summary() } }, selectedProfileId: 'p1' })}
      />,
    );
    fireEvent.change(screen.getByLabelText('Perfil de candidatura'), { target: { value: 'p2' } });
    expect(push).toHaveBeenCalledWith('/?profileId=p2');
    expect(screen.getByRole('status')).toHaveTextContent('Carregando o resumo deste perfil');
  });

  it('notes active jobs awaiting confirmation', () => {
    render(
      <Dashboard
        {...props({
          summaries: { p1: { ok: true, data: summary({ activeAwaitingConfirmation: 3 }) } },
        })}
      />,
    );
    expect(
      screen.getByText('3 ativas não apareceram na última coleta completa e estão em verificação'),
    ).toBeInTheDocument();
  });

  it('reports companies and the real last collection instead of the old "apenas configuração" text', () => {
    render(<Dashboard {...props()} />);
    expect(screen.getByText('2 empresas configuradas · 1 com coleta ativada')).toBeInTheDocument();
    expect(
      screen.getByText(/Última coleta concluída: .* \(agendada, sucesso\)/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Apenas configuração/)).not.toBeInTheDocument();
  });

  it('says when no collection has finished yet', () => {
    render(
      <Dashboard {...props({ lastCollection: { ok: true, data: { lastFinished: null } } })} />,
    );
    expect(screen.getByText('Nenhuma coleta concluída ainda')).toBeInTheDocument();
  });

  it('contains each failing section without blanking the others', () => {
    render(
      <Dashboard
        {...props({
          summaries: { p1: { ok: false, failure }, p2: { ok: false, failure } },
          companies: {
            ok: false,
            failure: { ...failure, operation: 'carregar empresas', kind: 'error' },
          },
          lastCollection: {
            ok: false,
            failure: { ...failure, operation: 'carregar a última coleta' },
          },
        })}
      />,
    );
    expect(screen.getAllByRole('alert')).toHaveLength(3);
    expect(
      screen.getByText(/Não conseguimos carregar o resumo das vagas deste perfil/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Algo deu errado ao carregar as empresas configuradas/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Não conseguimos carregar a última coleta/)).toBeInTheDocument();
    expect(screen.queryByText('Vagas ativas')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Perfil de candidatura')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Gerenciar empresas' })).toBeInTheDocument();
  });

  it('supports an empty profile list', () => {
    render(<Dashboard {...props({ profiles: [], summaries: {} })} />);
    expect(
      screen.getByRole('heading', { name: 'Crie seu primeiro perfil de candidatura' }),
    ).toBeInTheDocument();
  });

  it('never renders the demo cards, labels or example analyses', () => {
    const { container } = render(<Dashboard {...props()} />);
    for (const forbidden of [
      'Total de oportunidades',
      'Recomendadas',
      'Vale considerar',
      'Descartadas',
      'Análises de vagas de exemplo',
      'Senior Frontend Engineer',
      'Product Engineer',
      'Senior Data Analyst',
      'Junior React Developer',
      'PHP Platform Engineer',
    ])
      expect(container).not.toHaveTextContent(forbidden);
  });
});

describe('no demo data in the app', () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? walk(path) : [path];
    });
  it('never imports mock-data from src/app or non-test src/features files', () => {
    const files = [...walk('src/app'), ...walk('src/features')].filter(
      (file) => /\.(ts|tsx)$/.test(file) && !/\.test\.(ts|tsx)$/.test(file),
    );
    expect(files.length).toBeGreaterThan(10);
    const offenders = files.filter((file) => /mock-data/.test(readFileSync(file, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
