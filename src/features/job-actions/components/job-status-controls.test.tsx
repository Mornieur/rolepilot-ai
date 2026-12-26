import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({ save: vi.fn(), undo: vi.fn(), refresh: vi.fn() }));
vi.mock('@/features/job-actions/actions', () => ({
  saveJobStatusAction: server.save,
  undoJobStatusAction: server.undo,
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: server.refresh }) }));

import { JobStatusControls } from './job-status-controls';

const sent = (mock: typeof server.save, call = 0) =>
  Object.fromEntries((mock.mock.calls[call][1] as FormData).entries());
const status = () => screen.getByText(/^Estado atual:/);

/** A promise the test resolves by hand, to look at the page while the request is in flight. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

describe('JobStatusControls', () => {
  beforeEach(() => {
    server.save.mockReset();
    server.undo.mockReset();
    server.refresh.mockReset();
  });

  it('starts without a decision and offers the four decisions', () => {
    render(<JobStatusControls profileId="profile" jobId="job" onChange={vi.fn()} />);
    expect(status()).toHaveTextContent('Estado atual: Sem decisão');
    for (const name of ['Salvar', 'Já me candidatei', 'Ignorar', 'Não tenho interesse'])
      expect(screen.getByRole('button', { name })).toBeEnabled();
  });

  it('blocks every decision while one is pending and applies only the server answer', async () => {
    const answer = deferred<unknown>();
    server.save.mockReturnValue(answer.promise);
    const onChange = vi.fn();
    render(<JobStatusControls profileId="profile" jobId="job" onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    // A second click (same or another decision) while pending sends nothing.
    fireEvent.click(screen.getByRole('button', { name: 'Salvando…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ignorar' }));
    expect(server.save).toHaveBeenCalledOnce();
    expect(sent(server.save)).toEqual({ profileId: 'profile', jobId: 'job', status: 'saved' });
    for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Salvando…' })).toHaveAttribute('aria-busy', 'true');
    // Nothing changes on screen before the server answers.
    expect(status()).toHaveTextContent('Sem decisão');
    expect(onChange).not.toHaveBeenCalled();

    await act(async () => answer.resolve({ status: 'success', current: 'saved', message: 'Ok.' }));
    expect(status()).toHaveTextContent('Estado atual: Salva');
    expect(onChange).toHaveBeenCalledWith('saved');
    expect(screen.getByRole('button', { name: 'Remover dos salvos' })).toBeEnabled();
  });

  it.each([
    ['saved', 'Remover dos salvos', 'Removida dos salvos.', 'Salvar'],
    ['ignored', 'Desfazer ignorar', 'Ignorar desfeito.', 'Ignorar'],
    [
      'rejected',
      'Desfazer “Não tenho interesse”',
      '“Não tenho interesse” desfeito.',
      'Não tenho interesse',
    ],
  ] as const)(
    'reverts %s through its active control',
    async (current, undoLabel, message, restored) => {
      server.undo.mockResolvedValue({ status: 'success', current: 'new', message });
      const onChange = vi.fn();
      render(
        <JobStatusControls
          profileId="profile"
          jobId="job"
          currentStatus={current}
          onChange={onChange}
        />,
      );
      fireEvent.click(screen.getByRole('button', { name: undoLabel }));
      await waitFor(() => expect(status()).toHaveTextContent('Estado atual: Sem decisão'));
      expect(sent(server.undo)).toEqual({ profileId: 'profile', jobId: 'job', expected: current });
      expect(server.save).not.toHaveBeenCalled();
      expect(onChange).toHaveBeenCalledWith('new');
      expect(screen.getByRole('status')).toHaveTextContent(message);
      expect(screen.getByRole('button', { name: restored })).toBeEnabled();
    },
  );

  it('asks before undoing an application with tracking, and keeps it when the person declines', async () => {
    const confirm = { status: 'confirm', current: 'applied', applicationStage: 'interview' };
    server.undo
      .mockResolvedValueOnce(confirm)
      .mockResolvedValueOnce(confirm)
      .mockResolvedValueOnce({
        status: 'success',
        current: 'new',
        message: 'Marcação de candidatura desfeita.',
      });
    const onChange = vi.fn();
    render(
      <JobStatusControls
        profileId="profile"
        jobId="job"
        currentStatus="applied"
        onChange={onChange}
      />,
    );
    const undo = screen.getByRole('button', { name: 'Desfazer marcação de candidatura' });
    fireEvent.click(undo);

    const question = await screen.findByRole('heading', {
      name: 'Desfazer a marcação de candidatura?',
    });
    expect(question).toHaveFocus();
    expect(screen.getByText(/continua salvo, na etapa “Entrevista”/)).toBeInTheDocument();
    expect(sent(server.undo)).not.toHaveProperty('confirmed');
    expect(status()).toHaveTextContent('Candidatada');
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Manter como candidatada' }));
    expect(screen.queryByRole('heading', { name: /Desfazer a marcação/ })).not.toBeInTheDocument();
    expect(undo).toHaveFocus();
    expect(server.undo).toHaveBeenCalledOnce();

    fireEvent.click(undo);
    fireEvent.click(await screen.findByRole('button', { name: 'Desfazer marcação' }));
    await waitFor(() => expect(status()).toHaveTextContent('Sem decisão'));
    expect(sent(server.undo, 1)).not.toHaveProperty('confirmed');
    expect(sent(server.undo, 2)).toMatchObject({ expected: 'applied', confirmed: '1' });
    expect(onChange).toHaveBeenCalledWith('new');
    expect(screen.queryByRole('link', { name: 'Ver em Candidaturas' })).not.toBeInTheDocument();
  });

  it('keeps the decision and explains when the undo fails', async () => {
    server.undo.mockRejectedValue(new Error('network'));
    const onChange = vi.fn();
    render(
      <JobStatusControls
        profileId="profile"
        jobId="job"
        currentStatus="saved"
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Remover dos salvos' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível desfazer a decisão. Nada mudou; tente de novo.',
    );
    expect(status()).toHaveTextContent('Estado atual: Salva');
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Remover dos salvos' })).toBeEnabled();
  });

  it('shows the decision the server reports when it changed before the undo', async () => {
    server.undo.mockResolvedValue({
      status: 'error',
      current: 'ignored',
      message: 'A decisão mudou antes deste pedido: agora está “Ignorada”. Nada foi desfeito.',
    });
    render(<JobStatusControls profileId="profile" jobId="job" currentStatus="saved" />);
    fireEvent.click(screen.getByRole('button', { name: 'Remover dos salvos' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nada foi desfeito.');
    expect(status()).toHaveTextContent('Estado atual: Ignorada');
    // Standalone (opportunity page): the server-rendered parts follow.
    expect(server.refresh).toHaveBeenCalledOnce();
  });

  it('explains the tracking and links to Candidaturas only when applied', () => {
    const { rerender } = render(<JobStatusControls profileId="profile" jobId="job" />);
    expect(screen.getByText(/“Já me candidatei” inicia o acompanhamento/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Ver em Candidaturas' })).not.toBeInTheDocument();
    rerender(<JobStatusControls profileId="profile" jobId="job" currentStatus="applied" />);
    expect(screen.getByRole('link', { name: 'Ver em Candidaturas' })).toHaveAttribute(
      'href',
      '/applications?profileId=profile',
    );
  });

  it('keeps only "Salvar" beside the main link in a list, and the rest under "Mais ações"', async () => {
    server.save.mockResolvedValue({ status: 'success', current: 'ignored', message: 'Ok.' });
    render(
      <JobStatusControls
        profileId="profile"
        jobId="job"
        onChange={vi.fn()}
        variant="compact"
        lead={<a href="/vaga">Ver vaga</a>}
      />,
    );
    expect(screen.getByRole('link', { name: 'Ver vaga' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Ignorar' })).not.toBeInTheDocument();
    const more = screen.getByRole('button', { name: 'Mais ações' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(more);
    expect(more).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Ignorar' }));
    await screen.findByRole('button', { name: 'Desfazer ignorar' });
    // The undo of the current decision never hides.
    fireEvent.click(more);
    expect(screen.getByRole('button', { name: 'Desfazer ignorar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Não tenho interesse' })).not.toBeInTheDocument();
  });

  it('registers the application at the end of the page and moves the focus to the tracking', async () => {
    server.save.mockResolvedValue({ status: 'success', current: 'applied', message: 'Ok.' });
    render(<JobStatusControls profileId="profile" jobId="job" variant="appliedOnly" />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    const apply = screen.getByRole('button', { name: 'Já me candidatei' });
    apply.focus();
    fireEvent.click(apply);
    const link = await screen.findByRole('link', { name: 'Ver em Candidaturas' });
    expect(sent(server.save)).toMatchObject({ status: 'applied' });
    await waitFor(() => expect(link).toHaveFocus());
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(server.refresh).toHaveBeenCalledOnce();
  });

  it('drops its last message when the decision changes elsewhere on the page', async () => {
    server.save.mockResolvedValue({
      status: 'success',
      current: 'applied',
      message: 'Registrada.',
    });
    const props = { profileId: 'profile', jobId: 'job', variant: 'appliedOnly' as const };
    const { rerender } = render(<JobStatusControls {...props} currentStatus="new" />);
    fireEvent.click(screen.getByRole('button', { name: 'Já me candidatei' }));
    await screen.findByText('Registrada.');
    rerender(<JobStatusControls {...props} currentStatus="applied" />);
    expect(screen.getByText('Registrada.')).toBeInTheDocument();
    rerender(<JobStatusControls {...props} currentStatus="new" />);
    expect(screen.queryByText('Registrada.')).not.toBeInTheDocument();
  });
});
