import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { initialJobStatusActionState } from '@/features/job-actions/action-state';
import type { InboxOpportunity } from '../types';

const dependencies = vi.hoisted(() => ({
  saveJobStatusAction: vi.fn(),
  undoJobStatusAction: vi.fn(),
}));
vi.mock('@/features/job-actions/actions', () => ({
  saveJobStatusAction: dependencies.saveJobStatusAction,
  undoJobStatusAction: dependencies.undoJobStatusAction,
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

import { OpportunityInbox } from './opportunity-inbox';

// The filters live in the address, which jsdom keeps between tests.
beforeEach(() => window.history.replaceState(null, '', '/'));

const opportunity = (
  id: string,
  companyName: string,
  decision: InboxOpportunity['decision'],
  isNew = false,
) =>
  ({
    job: {
      id,
      provider: 'greenhouse',
      targetCompanyId: 'company-1',
      externalId: id,
      title: `Senior Frontend Engineer ${id}`,
      location: 'Remote',
      descriptionText: 'React TypeScript remote',
      originalUrl: `https://jobs.example/${id}`,
      sourceUpdatedAt: null,
      language: 'en',
      departments: [],
      offices: [],
      firstSeenAt: '2026-08-11T10:00:00Z',
      lastSeenAt: '2026-08-11T10:00:00Z',
      createdAt: '2026-08-11T10:00:00Z',
      updatedAt: '2026-08-11T10:00:00Z',
      isActive: true,
    },
    profileId: 'profile-1',
    eligible: true,
    status: 'eligible',
    evaluatedAt: '2026-08-11T12:00:00Z',
    score: 82,
    reasons: [],
    matchedKeywords: [],
    matchedRequiredKeywords: [],
    matchedPreferredKeywords: [],
    excludedKeywordMatches: [],
    titleMatch: { matched: true, matchedTerms: [] },
    seniorityMatch: { matched: true, detectedSeniorities: [] },
    locationMatch: { matched: true, matchedTerms: [] },
    workModelMatch: { matched: true, detectedModels: ['remote'] },
    companyName,
    decision,
    priority: 'excellent',
    isNew,
  }) as InboxOpportunity;

describe('OpportunityInbox interactivity', () => {
  it('leads to the job, says how many filters are on, and starts from the filters in the address', () => {
    window.history.replaceState(null, '', '/inbox?profileId=profile-1&nota=80&empresa=Acme');
    render(
      <OpportunityInbox
        profileId="profile-1"
        opportunities={[opportunity('one', 'Acme', 'new'), opportunity('two', 'Beta', 'new')]}
      />,
    );
    expect(screen.getAllByRole('article')).toHaveLength(1);
    const href = screen.getByRole('link', { name: 'Ver vaga' }).getAttribute('href')!;
    expect(href).toMatch(/^\/opportunities\/one\?/);
    expect(new URLSearchParams(href.split('?')[1]).get('empresa')).toBe('Acme');
    const filters = screen.getByRole('button', { name: 'Filtros (2 ativos)' });
    expect(filters).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(filters);
    expect(filters).toHaveAttribute('aria-expanded', 'true');
  });

  beforeEach(() =>
    dependencies.saveJobStatusAction
      .mockReset()
      .mockResolvedValue({ status: 'success', current: 'saved', message: 'Decisão salva.' }),
  );

  it('separates the decision label from the recency indicator', () => {
    render(
      <OpportunityInbox
        profileId="profile-1"
        opportunities={[
          opportunity('old-undecided', 'Acme', 'new'),
          opportunity('recent-undecided', 'Beta', 'new', true),
          opportunity('recent-saved', 'Gamma', 'saved', true),
        ]}
        summary={{ compatible: 3, new: 2, saved: 1, excellent: 3 }}
      />,
    );

    const oldCard = screen.getByText('Senior Frontend Engineer old-undecided').closest('article');
    expect(oldCard).toHaveTextContent('Sem decisão');
    expect(oldCard).not.toHaveTextContent('Nova');

    const recentCard = screen
      .getByText('Senior Frontend Engineer recent-undecided')
      .closest('article');
    expect(recentCard).toHaveTextContent('Sem decisão');
    expect(recentCard).toHaveTextContent('Nova');

    const savedCard = screen.getByText('Senior Frontend Engineer recent-saved').closest('article');
    expect(savedCard).toHaveTextContent('Salva');
    expect(savedCard).toHaveTextContent('Nova');
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('filters opportunities by status and company inside the client boundary', () => {
    render(
      <OpportunityInbox
        profileId="profile-1"
        opportunities={[opportunity('one', 'Acme', 'new'), opportunity('two', 'Beta', 'saved')]}
        summary={{ compatible: 2, new: 1, saved: 1, excellent: 2 }}
      />,
    );

    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'saved' } });
    expect(screen.queryByText('Senior Frontend Engineer one')).not.toBeInTheDocument();
    expect(screen.getByText('Senior Frontend Engineer two')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Empresa'), { target: { value: 'Acme' } });
    expect(
      screen.getByRole('heading', { name: 'Nenhuma oportunidade com estes filtros.' }),
    ).toBeInTheDocument();

    expect(screen.getByRole('option', { name: 'Sem decisão e salvas' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Sem decisão' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Novas' })).not.toBeInTheDocument();
  });

  it('shows only jobs that reach the minimum score, limit included', () => {
    const scored = (id: string, score: number) => ({ ...opportunity(id, 'Acme', 'new'), score });
    render(
      <OpportunityInbox
        profileId="profile-1"
        opportunities={[scored('a', 95), scored('b', 90), scored('c', 80), scored('d', 65)]}
      />,
    );
    const shown = () =>
      screen.queryAllByRole('article').map((card) => within(card).getByText(/\/100$/).textContent);
    const minimum = screen.getByLabelText('Nota mínima');
    expect(
      within(minimum)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Todas', '70 ou mais', '80 ou mais', '90 ou mais']);
    expect(shown()).toEqual(['95/100', '90/100', '80/100', '65/100']);
    fireEvent.change(minimum, { target: { value: '80' } });
    expect(shown()).toEqual(['95/100', '90/100', '80/100']);
    fireEvent.change(minimum, { target: { value: '90' } });
    expect(shown()).toEqual(['95/100', '90/100']);
  });

  it('says the filters hide everything and clears them in one click', () => {
    render(
      <OpportunityInbox
        profileId="profile-1"
        opportunities={[{ ...opportunity('one', 'Acme', 'new'), score: 65 }]}
      />,
    );
    fireEvent.change(screen.getByLabelText('Nota mínima'), { target: { value: '90' } });
    expect(
      screen.getByRole('heading', { name: 'Nenhuma oportunidade com estes filtros.' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(screen.getByText('Senior Frontend Engineer one')).toBeInTheDocument();
    expect(screen.getByLabelText('Nota mínima')).toHaveValue('0');
  });

  it('executes a quick action and immediately reflects its persisted decision', async () => {
    render(
      <OpportunityInbox
        profileId="profile-1"
        opportunities={[opportunity('one', 'Acme', 'new')]}
        summary={{ compatible: 1, new: 1, saved: 0, excellent: 1 }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() =>
      expect(dependencies.saveJobStatusAction).toHaveBeenCalledWith(
        initialJobStatusActionState,
        expect.any(FormData),
      ),
    );
    expect(await screen.findByRole('button', { name: 'Remover dos salvos' })).toBeEnabled();
    expect(screen.getByRole('status')).toHaveTextContent('Decisão salva.');
    expect(screen.getByLabelText('Resumo diário')).toHaveTextContent(
      '1salvas entre as compatíveis',
    );
  });

  it('keeps a decided job on screen with its undo control and recounts after each answer', async () => {
    dependencies.saveJobStatusAction.mockResolvedValue({
      status: 'success',
      current: 'ignored',
      message: 'Decisão salva.',
    });
    dependencies.undoJobStatusAction.mockResolvedValue({
      status: 'success',
      current: 'new',
      message: 'Ignorar desfeito.',
    });
    render(
      <OpportunityInbox
        profileId="profile-1"
        opportunities={[opportunity('one', 'Acme', 'saved'), opportunity('two', 'Beta', 'new')]}
        summary={{ compatible: 2, new: 0, saved: 1, excellent: 2 }}
      />,
    );
    const summary = screen.getByLabelText('Resumo diário');
    expect(summary).toHaveTextContent('1salvas entre as compatíveis');
    const card = screen.getByText('Senior Frontend Engineer one').closest('article')!;

    // "Ignorar" leaves the default filter (sem decisão e salvas), but the card stays until the
    // filter changes, so the same control can undo it.
    fireEvent.click(within(card).getByRole('button', { name: 'Mais ações' }));
    fireEvent.click(within(card).getByRole('button', { name: 'Ignorar' }));
    const undo = await within(card).findByRole('button', { name: 'Desfazer ignorar' });
    expect(card).toHaveTextContent('Ignorada');
    expect(summary).toHaveTextContent('0salvas entre as compatíveis');

    fireEvent.click(undo);
    await waitFor(() => expect(card).toHaveTextContent('Estado atual: Sem decisão'));
    expect(within(card).getByRole('button', { name: 'Ignorar' })).toBeEnabled();
    expect(dependencies.undoJobStatusAction).toHaveBeenCalledOnce();
    const sent = dependencies.undoJobStatusAction.mock.calls[0][1] as FormData;
    expect(sent.get('expected')).toBe('ignored');

    // Changing a filter applies it to every card again.
    fireEvent.click(within(card).getByRole('button', { name: 'Ignorar' }));
    await within(card).findByRole('button', { name: 'Desfazer ignorar' });
    fireEvent.change(screen.getByLabelText('Empresa'), { target: { value: 'all' } });
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'actionable' } });
    expect(screen.queryByText('Senior Frontend Engineer one')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'ignored' } });
    expect(screen.getByText('Senior Frontend Engineer one')).toBeInTheDocument();
  });

  it('shows the new profile opportunities when the selected profile changes', () => {
    const summary = { compatible: 1, new: 1, saved: 0, excellent: 1 };
    const view = render(
      <OpportunityInbox
        profileId="profile-1"
        opportunities={[opportunity('frontend-job', 'Acme', 'new')]}
        summary={summary}
      />,
    );
    expect(screen.getByText('Senior Frontend Engineer frontend-job')).toBeInTheDocument();

    view.rerender(
      <OpportunityInbox
        profileId="profile-2"
        opportunities={[opportunity('data-job', 'Beta', 'new')]}
        summary={summary}
      />,
    );
    expect(screen.getByText('Senior Frontend Engineer data-job')).toBeInTheDocument();
    expect(screen.queryByText('Senior Frontend Engineer frontend-job')).not.toBeInTheDocument();
  });
});

describe('OpportunityInbox verification badge', () => {
  it('flags active jobs absent from the last complete collection', () => {
    const waiting = opportunity('w', 'Acme', 'new');
    waiting.job.missingSuccessfulRuns = 1;
    render(
      <OpportunityInbox
        profileId="profile-1"
        opportunities={[waiting, opportunity('ok', 'Acme', 'new')]}
        summary={{ compatible: 2, new: 0, saved: 0, excellent: 2 }}
      />,
    );
    expect(screen.getAllByText('Em verificação: ausente da última coleta completa')).toHaveLength(
      1,
    );
  });
});
