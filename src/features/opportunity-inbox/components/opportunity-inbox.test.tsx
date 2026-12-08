import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { initialJobStatusActionState } from '@/features/job-actions/action-state';
import type { InboxOpportunity } from '../types';

const dependencies = vi.hoisted(() => ({ saveJobStatusAction: vi.fn() }));
vi.mock('@/features/job-actions/actions', () => ({
  saveJobStatusAction: dependencies.saveJobStatusAction,
}));

import { OpportunityInbox } from './opportunity-inbox';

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
  beforeEach(() =>
    dependencies.saveJobStatusAction
      .mockReset()
      .mockResolvedValue({ status: 'success', current: 'saved', message: 'DecisÃ£o salva.' }),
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

  it('filters opportunities by status, priority, and company inside the client boundary', () => {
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

    // A saved opportunity exists (at Beta), so the message must not claim none was saved.
    fireEvent.change(screen.getByLabelText('Empresa'), { target: { value: 'Acme' } });
    expect(
      screen.getByRole('heading', { name: 'Nenhuma oportunidade com estes filtros.' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('2 oportunidades compatíveis fora destes filtros.'),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Prioridade'), { target: { value: 'review' } });
    expect(
      screen.getByRole('heading', { name: 'Nenhuma oportunidade com estes filtros.' }),
    ).toBeInTheDocument();

    expect(screen.getByRole('option', { name: 'Sem decisão e salvas' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Sem decisão' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Novas' })).not.toBeInTheDocument();
  });

  it('clears every filter from the empty state and returns focus to the list', () => {
    render(
      <OpportunityInbox
        profileId="profile-1"
        opportunities={[opportunity('one', 'Acme', 'new'), opportunity('two', 'Beta', 'saved')]}
        summary={{ compatible: 2, new: 1, saved: 1, excellent: 2 }}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'rejected' } });
    fireEvent.change(screen.getByLabelText('Empresa'), { target: { value: 'Acme' } });
    expect(screen.getByText('Mostrando 0 de 2 oportunidades compatíveis.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));

    expect(screen.getByLabelText('Status')).toHaveValue('actionable');
    expect(screen.getByLabelText('Prioridade')).toHaveValue('all');
    expect(screen.getByLabelText('Empresa')).toHaveValue('all');
    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(screen.getByRole('heading', { name: 'Oportunidades para revisar' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument();
  });

  it('offers the full list when the default view is empty and shows a no-data state', () => {
    const { unmount } = render(
      <OpportunityInbox
        profileId="profile-1"
        opportunities={[opportunity('one', 'Acme', 'applied')]}
        summary={{ compatible: 1, new: 0, saved: 0, excellent: 1 }}
      />,
    );
    expect(
      screen.getByRole('heading', {
        name: 'Nenhuma oportunidade sem decisão ou salva no momento.',
      }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver todas compatíveis' }));
    expect(screen.getByLabelText('Status')).toHaveValue('all');
    expect(screen.getAllByRole('article')).toHaveLength(1);
    unmount();

    render(
      <OpportunityInbox
        profileId="profile-1"
        opportunities={[]}
        summary={{ compatible: 0, new: 0, saved: 0, excellent: 0 }}
      />,
    );
    expect(
      screen.getByRole('heading', { name: 'Nenhuma oportunidade compatível no momento.' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Avaliar vagas' })).toHaveAttribute(
      'href',
      '/jobs/evaluate',
    );
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument();
  });

  it('announces a failed quick action as an error and keeps the previous decision', async () => {
    dependencies.saveJobStatusAction.mockResolvedValueOnce({
      status: 'error',
      message: 'Não foi possível salvar a decisão.',
    });
    render(
      <OpportunityInbox
        profileId="profile-1"
        opportunities={[opportunity('one', 'Acme', 'new')]}
        summary={{ compatible: 1, new: 1, saved: 0, excellent: 1 }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível salvar a decisão.',
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar' })).toHaveAttribute('aria-pressed', 'false');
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
    expect(screen.getByRole('button', { name: 'Salvar' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('DecisÃ£o salva.');
  });
});
