import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Dashboard } from './dashboard';
import { jobAnalyses, jobs, mockProfileIds } from '../mock-data';
import type { CandidateProfile } from '@/types/domain';
import type { TargetCompany } from '@/types/domain';

const profiles: CandidateProfile[] = [
  {
    id: mockProfileIds.frontend,
    name: 'Frontend specialist',
    desiredRoles: ['Frontend Engineer', 'React Engineer'],
    acceptedSeniorities: ['senior', 'staff'],
    requiredSkills: ['React', 'TypeScript'],
    preferredSkills: [],
    excludedSkills: [],
    acceptedWorkModels: ['remote', 'hybrid'],
    locations: ['Brazil'],
  },
  {
    id: mockProfileIds.data,
    name: 'Data and BI specialist',
    desiredRoles: ['Data Analyst'],
    acceptedSeniorities: ['mid', 'senior'],
    requiredSkills: ['SQL', 'Python'],
    preferredSkills: [],
    excludedSkills: [],
    acceptedWorkModels: ['remote', 'hybrid'],
    locations: ['Brazil'],
  },
];

const companies: TargetCompany[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Example Platform',
    provider: 'greenhouse',
    boardIdentifier: 'example-platform',
    enabled: true,
    priority: 'high',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Sample Studio',
    provider: 'lever',
    boardIdentifier: 'sample-studio',
    enabled: false,
    priority: 'normal',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

describe('Dashboard', () => {
  it('renders the initial profile, mocked jobs, and recommendation labels', () => {
    render(<Dashboard profiles={profiles} jobs={jobs} analyses={jobAnalyses} />);

    expect(
      screen.getByRole('heading', { name: 'Inteligência de vagas para decisões focadas.' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Senior Frontend Engineer')).toBeInTheDocument();
    expect(screen.getAllByText('Recomendada')).toHaveLength(1);
    expect(screen.getAllByText('Vale considerar')).toHaveLength(2);
    expect(screen.getAllByText('Descartada')).toHaveLength(3);
    expect(screen.getByText('Forte compatibilidade com React e TypeScript')).toBeInTheDocument();
  });

  it('updates job analyses and summary values when the profile changes', () => {
    render(<Dashboard profiles={profiles} jobs={jobs} analyses={jobAnalyses} />);

    expect(screen.getByText('94%')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Perfil de candidatura'), {
      target: { value: mockProfileIds.data },
    });

    expect(screen.getByText('96%')).toBeInTheDocument();
    expect(screen.getByText('Forte compatibilidade com SQL e Python')).toBeInTheDocument();
    expect(screen.getAllByText('Descartada')).toHaveLength(3);
  });

  it('supports a single persisted profile and an empty profile list', () => {
    const { rerender } = render(
      <Dashboard profiles={[profiles[0]]} jobs={jobs} analyses={jobAnalyses} />,
    );
    expect(screen.getByLabelText('Perfil de candidatura')).toHaveValue(mockProfileIds.frontend);

    rerender(<Dashboard profiles={[]} jobs={jobs} analyses={jobAnalyses} />);
    expect(
      screen.getByRole('heading', { name: 'Crie seu primeiro perfil de candidatura' }),
    ).toBeInTheDocument();
  });

  it('summarizes configured companies without implying collection is active', () => {
    render(
      <Dashboard profiles={profiles} jobs={jobs} analyses={jobAnalyses} companies={companies} />,
    );
    expect(screen.getByRole('heading', { name: 'Monitoramento de empresas' })).toBeInTheDocument();
    expect(
      screen.getByText('Apenas configuração: a coleta de vagas ainda não está ativa.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Empresas monitoradas').parentElement).toHaveTextContent('2');
    expect(screen.getByText('Monitoramento ativo').parentElement).toHaveTextContent('1');
    expect(screen.getByText('Prioridade alta').parentElement).toHaveTextContent('1');
  });

  it('links to deterministic persisted-job evaluation', () => {
    render(<Dashboard profiles={profiles} jobs={jobs} analyses={jobAnalyses} />);
    expect(screen.getByRole('link', { name: 'Avaliar vagas coletadas' })).toHaveAttribute(
      'href',
      '/jobs/evaluate',
    );
    expect(screen.getByRole('link', { name: 'Visão geral' })).toHaveAttribute('href', '/insights');
  });

  it('shows per-profile job-action counters, including zero, and switches them with the profile', () => {
    render(
      <Dashboard
        profiles={profiles}
        jobs={jobs}
        analyses={jobAnalyses}
        jobStatusCountsByProfile={{
          [mockProfileIds.frontend]: { new: 0, saved: 3, ignored: 0, applied: 1, rejected: 0 },
          [mockProfileIds.data]: { new: 0, saved: 0, ignored: 2, applied: 0, rejected: 4 },
        }}
      />,
    );
    expect(screen.getByText('Salvas').parentElement).toHaveTextContent('3');
    expect(screen.getByText('Ignoradas').parentElement).toHaveTextContent('0');
    fireEvent.change(screen.getByLabelText('Perfil de candidatura'), {
      target: { value: mockProfileIds.data },
    });
    expect(screen.getByText('Salvas').parentElement).toHaveTextContent('0');
    expect(screen.getByText('Não tenho interesse').parentElement).toHaveTextContent('4');
  });
});
