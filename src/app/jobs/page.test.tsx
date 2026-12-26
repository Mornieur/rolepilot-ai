import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const dependencies = vi.hoisted(() => ({ loadPersistedJobs: vi.fn() }));
vi.mock('@/features/auth/server/auth', () => ({
  requirePageUser: vi.fn().mockResolvedValue({ id: 'user-1', role: 'user' }),
}));

vi.mock('@/features/jobs/server/load-jobs', () => ({
  loadPersistedJobs: dependencies.loadPersistedJobs,
}));

vi.mock('@/features/companies/server/load-companies', () => ({
  loadTargetCompanies: vi.fn().mockResolvedValue({
    companies: [{ id: 'company-1', name: 'Acme Brasil' }],
    error: null,
  }),
}));

import JobsPage from './page';

const job = {
  id: 'job-1',
  provider: 'greenhouse',
  targetCompanyId: 'company-1',
  externalId: 'external-1',
  title: 'Senior Frontend Engineer',
  location: 'Remote',
  descriptionText: null,
  originalUrl: 'https://example.test/jobs/1',
  sourceUpdatedAt: '2026-08-01T00:00:00Z',
  language: null,
  departments: ['Engineering'],
  offices: ['Brazil'],
  firstSeenAt: '2026-08-01T00:00:00Z',
  lastSeenAt: '2026-08-02T00:00:00Z',
  createdAt: '2026-08-01T00:00:00Z',
  updatedAt: '2026-08-02T00:00:00Z',
};

describe('JobsPage', () => {
  it('renders persisted jobs as clearly labelled source records with safe external links', async () => {
    dependencies.loadPersistedJobs.mockResolvedValue({ jobs: [job], error: null });

    render(await JobsPage());

    expect(screen.getByRole('heading', { name: 'Vagas coletadas' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: job.title })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /ver anúncio original/i })).toHaveAttribute(
      'href',
      job.originalUrl,
    );
    expect(screen.getByText('Acme Brasil · Remote')).toBeInTheDocument();
    expect(screen.queryByText(/greenhouse/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: `Ver vaga: ${job.title}` })).toHaveAttribute(
      'href',
      '/opportunities/job-1',
    );
    expect(screen.getByRole('link', { name: 'Avaliar vagas' })).toHaveAttribute(
      'href',
      '/jobs/evaluate',
    );
  });

  it('renders controlled empty and error states', async () => {
    dependencies.loadPersistedJobs.mockResolvedValue({ jobs: [], error: null });
    const view = render(await JobsPage());
    expect(screen.getByText('Nenhuma vaga coletada ainda')).toBeInTheDocument();

    view.unmount();
    dependencies.loadPersistedJobs.mockResolvedValue({
      jobs: null,
      error: 'Connection unavailable.',
    });
    render(await JobsPage());
    expect(screen.getByRole('alert')).toHaveTextContent('Connection unavailable.');
  });

  it('shows one page of collected jobs with links to the neighbouring pages', async () => {
    dependencies.loadPersistedJobs.mockResolvedValue({
      jobs: [job],
      error: null,
      total: 120,
      page: 2,
      pageSize: 50,
    });
    render(await JobsPage({ searchParams: Promise.resolve({ pagina: '2' }) }));
    expect(dependencies.loadPersistedJobs).toHaveBeenLastCalledWith(2);
    const pages = screen.getByRole('navigation', { name: 'Páginas de vagas' });
    expect(pages).toHaveTextContent('51–100 de 120 vagas · página 2 de 3');
    expect(screen.getAllByRole('link', { name: 'Página anterior' })[0]).toHaveAttribute(
      'href',
      '/jobs',
    );
    expect(screen.getAllByRole('link', { name: 'Próxima página' })[0]).toHaveAttribute(
      'href',
      '/jobs?pagina=3',
    );
  });

  it.each(['0', '-1', 'abc', '1.5', '999999'])(
    'reads an invalid page %s as the first',
    async (pagina) => {
      dependencies.loadPersistedJobs.mockResolvedValue({ jobs: [job], error: null, total: 1 });
      render(await JobsPage({ searchParams: Promise.resolve({ pagina }) }));
      expect(dependencies.loadPersistedJobs).toHaveBeenLastCalledWith(1);
      expect(screen.queryByRole('link', { name: 'Próxima página' })).not.toBeInTheDocument();
    },
  );

  it('offers the first page when the requested one is past the end', async () => {
    dependencies.loadPersistedJobs.mockResolvedValue({ jobs: [], error: null, total: 3 });
    render(await JobsPage({ searchParams: Promise.resolve({ pagina: '9' }) }));
    expect(screen.getByText('Esta página não existe')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir para a primeira página' })).toHaveAttribute(
      'href',
      '/jobs',
    );
  });
});
