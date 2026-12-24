import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrackedApplication } from '@/features/applications/types';

const actions = vi.hoisted(() => ({
  change: vi.fn(),
  undo: vi.fn(),
  notes: vi.fn(),
}));
vi.mock('@/features/applications/actions', () => ({
  changeApplicationStageAction: actions.change,
  undoApplicationStageAction: actions.undo,
  saveApplicationNotesAction: actions.notes,
}));

import { ApplicationCard } from './application-card';

const build = (overrides: Partial<TrackedApplication> = {}): TrackedApplication => ({
  id: 'app-1',
  profileId: 'profile-1',
  jobId: 'job-1',
  stage: 'applied',
  appliedAt: '2026-08-10T15:00:00Z',
  lastChangedAt: '2026-08-10T15:00:00Z',
  notes: 'Falar com Ana',
  canUndo: false,
  hasKit: false,
  decisionUndone: false,
  job: {
    title: 'Engenheira Frontend',
    companyName: 'Acme',
    originalUrl: 'https://vagas.example/1',
    isActive: true,
  },
  events: [
    {
      id: 'e1',
      kind: 'created',
      fromStage: null,
      toStage: 'applied',
      createdAt: '2026-08-10T15:00:00Z',
    },
  ],
  ...overrides,
});

describe('ApplicationCard', () => {
  beforeEach(() => {
    Object.values(actions).forEach((mock) => mock.mockReset());
  });

  it('renders labels, dates, links and stage hints', () => {
    render(<ApplicationCard application={build()} />);
    expect(screen.getByRole('heading', { name: 'Engenheira Frontend' })).toBeInTheDocument();
    expect(screen.getByLabelText('Etapa')).toHaveValue('applied');
    expect(screen.getByLabelText('Notas')).toHaveValue('Falar com Ana');
    expect(screen.getByText(/Candidatada em/)).toBeInTheDocument();
    expect(screen.getByText(/Última mudança em/)).toBeInTheDocument();
    expect(screen.getByText(/Recusada: A empresa recusou\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver oportunidade' })).toHaveAttribute(
      'href',
      '/opportunities/job-1?profileId=profile-1',
    );
    const original = screen.getByRole('link', { name: /Abrir vaga original/ });
    expect(original).toHaveAttribute('target', '_blank');
    expect(original).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.queryByText('Vaga encerrada')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Ver kit de candidatura' })).not.toBeInTheDocument();
    expect(screen.getByText('Candidatura registrada', { exact: false })).toBeInTheDocument();
  });

  it('handles unknown date, closed job, missing original url and kit link', () => {
    render(
      <ApplicationCard
        application={build({
          appliedAt: null,
          hasKit: true,
          job: { title: 'Vaga', companyName: null, originalUrl: null, isActive: false },
          events: [
            {
              id: 'e0',
              kind: 'imported',
              fromStage: null,
              toStage: 'applied',
              createdAt: '2026-08-10T15:00:00Z',
            },
          ],
        })}
      />,
    );
    expect(screen.getByText(/Data da candidatura desconhecida/)).toBeInTheDocument();
    // The migration time is not a real change, so it is not shown as one.
    expect(screen.queryByText(/Última mudança em/)).not.toBeInTheDocument();
    expect(screen.getByText('Vaga encerrada')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Abrir vaga original/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver kit de candidatura' })).toHaveAttribute(
      'href',
      '/opportunities/job-1?profileId=profile-1#application-kit',
    );
    expect(
      screen.getByText('Incluída no acompanhamento (data real desconhecida)'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar etapa' })).toBeDisabled();
  });

  it('disables undo when there is nothing to undo and shows correction text', () => {
    render(
      <ApplicationCard
        application={build({
          events: [
            {
              id: 'c1',
              kind: 'correction',
              fromStage: 'interview',
              toStage: 'applied',
              createdAt: '2026-08-11T15:00:00Z',
            },
          ],
        })}
      />,
    );
    expect(screen.getByRole('button', { name: 'Desfazer última mudança' })).toBeDisabled();
    expect(screen.getByText(/Correção: voltou de Entrevista para Candidatada/)).toBeInTheDocument();
  });

  it('counts note characters and keeps the text when saving fails', async () => {
    actions.notes.mockResolvedValue({ status: 'error', message: 'Falha ao salvar.' });
    render(<ApplicationCard application={build({ notes: '' })} />);
    expect(screen.getByText('0/2000')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Notas'), { target: { value: 'Olá' } });
    expect(screen.getByText('3/2000')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar notas' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Falha ao salvar.');
    expect(screen.getByLabelText('Notas')).toHaveValue('Olá');
    expect(actions.notes).toHaveBeenCalledOnce();
    const formData = actions.notes.mock.calls[0][1] as FormData;
    expect(formData.get('notes')).toBe('Olá');
  });

  it('confirms saved notes', async () => {
    actions.notes.mockResolvedValue({ status: 'success', message: 'Notas salvas.' });
    render(<ApplicationCard application={build()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar notas' }));
    expect(await screen.findByText('Notas salvas.')).toBeInTheDocument();
  });

  it('changes the stage with a fresh request id and adopts the returned state', async () => {
    actions.change.mockResolvedValue({
      status: 'success',
      message: 'Etapa atualizada.',
      stage: 'interview',
      canUndo: true,
      events: [
        build().events[0],
        {
          id: 'e2',
          kind: 'change',
          fromStage: 'applied',
          toStage: 'interview',
          createdAt: '2026-08-12T15:00:00Z',
        },
      ],
    });
    render(<ApplicationCard application={build()} />);
    fireEvent.change(screen.getByLabelText('Etapa'), { target: { value: 'interview' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar etapa' }));
    expect(await screen.findByText('Etapa atualizada.')).toBeInTheDocument();
    const formData = actions.change.mock.calls[0][1] as FormData;
    expect(formData.get('stage')).toBe('interview');
    expect(formData.get('expectedStage')).toBe('applied');
    expect(formData.get('requestId')).toMatch(/[0-9a-f-]{36}/);
    expect(screen.getByRole('button', { name: 'Desfazer última mudança' })).toBeEnabled();
    expect(screen.getByText(/De Candidatada para Entrevista/)).toBeInTheDocument();
    expect(screen.getByText('Histórico (2)')).toBeInTheDocument();
  });

  it('on conflict shows the message and adopts the stored stage', async () => {
    actions.change.mockResolvedValue({
      status: 'error',
      message: 'A etapa mudou em outra aba.',
      stage: 'offer',
      canUndo: true,
      events: build().events,
    });
    render(<ApplicationCard application={build()} />);
    fireEvent.change(screen.getByLabelText('Etapa'), { target: { value: 'rejected' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar etapa' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('A etapa mudou em outra aba.');
    await waitFor(() => expect(screen.getByLabelText('Etapa')).toHaveValue('offer'));
    expect(screen.getByRole('button', { name: 'Desfazer última mudança' })).toBeEnabled();
  });

  it('undoes using the persisted stage', async () => {
    actions.undo.mockResolvedValue({
      status: 'success',
      stage: 'applied',
      canUndo: false,
      events: build().events,
    });
    render(<ApplicationCard application={build({ stage: 'interview', canUndo: true })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer última mudança' }));
    await waitFor(() => expect(screen.getByLabelText('Etapa')).toHaveValue('applied'));
    const formData = actions.undo.mock.calls[0][1] as FormData;
    expect(formData.get('expectedStage')).toBe('interview');
    expect(screen.getByRole('button', { name: 'Desfazer última mudança' })).toBeDisabled();
  });

  it('says when the applied decision was undone and keeps the tracking', () => {
    const view = render(<ApplicationCard application={build()} />);
    expect(screen.queryByText('Marcação desfeita')).not.toBeInTheDocument();
    view.unmount();
    render(<ApplicationCard application={build({ decisionUndone: true, stage: 'interview' })} />);
    expect(screen.getByText('Marcação desfeita')).toBeInTheDocument();
    expect(screen.getByText(/Este acompanhamento continua salvo/)).toBeInTheDocument();
    expect(screen.getByLabelText('Etapa')).toHaveValue('interview');
    expect(screen.getByLabelText('Notas')).toHaveValue('Falar com Ana');
  });
});
