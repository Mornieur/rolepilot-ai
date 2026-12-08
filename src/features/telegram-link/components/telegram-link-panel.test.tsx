import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TelegramLinkStatus } from '@/features/telegram-link/types';

const actions = vi.hoisted(() => ({ create: vi.fn(), unlink: vi.fn(), refresh: vi.fn() }));
vi.mock('@/features/telegram-link/actions', () => ({
  createTelegramLinkAction: actions.create,
  unlinkTelegramAction: actions.unlink,
  refreshTelegramStatusAction: actions.refresh,
}));

import { TelegramLinkPanel } from './telegram-link-panel';

const CODE = 'A'.repeat(43);
const url = `https://t.me/rolepilot_bot?start=${CODE}`;
const unlinked: TelegramLinkStatus = { linked: false, linkedAt: null, available: true };
const linked: TelegramLinkStatus = {
  linked: true,
  linkedAt: '2026-08-10T15:00:00Z',
  available: true,
};
const generated = {
  status: 'success' as const,
  link: { url, expiresAt: '2026-08-10T15:10:00Z' },
  linkStatus: unlinked,
};

describe('TelegramLinkPanel', () => {
  beforeEach(() => Object.values(actions).forEach((mock) => mock.mockReset()));

  it('shows the unlinked state with the note and the link button', () => {
    render(<TelegramLinkPanel initialStatus={unlinked} />);
    expect(screen.getByRole('heading', { name: 'Telegram', level: 2 })).toBeInTheDocument();
    expect(screen.getByText('Não vinculado')).toBeInTheDocument();
    expect(
      screen.getByText('Só vagas criadas depois do vínculo são enviadas.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vincular Telegram' })).toBeEnabled();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('generates a link once, shows it safely and never prints the code', async () => {
    let resolve: (value: typeof generated) => void = () => {};
    actions.create.mockReturnValue(new Promise((r) => (resolve = r)));
    render(<TelegramLinkPanel initialStatus={unlinked} />);
    const button = screen.getByRole('button', { name: 'Vincular Telegram' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(await screen.findByRole('button', { name: 'Gerando link…' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(actions.create).toHaveBeenCalledTimes(1);
    resolve(generated);
    const open = await screen.findByRole('link', { name: /Abrir Telegram/ });
    expect(open).toHaveAttribute('href', url);
    expect(open).toHaveAttribute('target', '_blank');
    expect(open).toHaveAttribute('rel', 'noopener noreferrer');
    expect(open).toHaveTextContent('(abre em nova aba)');
    expect(
      screen.getByText(/Este link vale por 10 minutos e funciona uma vez/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Válido até 12:10/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Já iniciei, atualizar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gerar novo link' })).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(CODE);
  });

  it('moves to linked after refreshing and keeps the link when still not linked', async () => {
    actions.create.mockResolvedValue(generated);
    actions.refresh
      .mockResolvedValueOnce({
        status: 'success',
        message: 'Ainda não vinculado.',
        linkStatus: unlinked,
      })
      .mockResolvedValueOnce({
        status: 'success',
        message: 'Telegram vinculado.',
        linkStatus: linked,
      });
    render(<TelegramLinkPanel initialStatus={unlinked} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vincular Telegram' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Já iniciei, atualizar' }));
    expect(await screen.findByText('Ainda não vinculado.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Abrir Telegram/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Já iniciei, atualizar' }));
    expect(await screen.findByText('Vinculado desde 10/08/2026')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Abrir Telegram/ })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Telegram vinculado.');
    // Focus moves in a passive effect after the commit that renders the text.
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Telegram' })).toHaveFocus());
  });

  it('offers the refresh after returning from Telegram without the link and answers visibly', async () => {
    // The page may have reloaded while the person was in Telegram: no link in memory.
    actions.refresh.mockResolvedValue({ status: 'success', linkStatus: unlinked });
    render(<TelegramLinkPanel initialStatus={unlinked} />);
    fireEvent.click(screen.getByRole('button', { name: 'Já iniciei, atualizar' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Ainda não vinculado. Toque em Iniciar no Telegram e atualize.',
    );
    expect(actions.refresh).toHaveBeenCalledTimes(1);
  });

  it('asks for confirmation in two steps before unlinking', async () => {
    actions.unlink.mockResolvedValue({
      status: 'success',
      message: 'Telegram desvinculado.',
      linkStatus: unlinked,
    });
    render(<TelegramLinkPanel initialStatus={linked} />);
    expect(screen.getByText('Vinculado desde 10/08/2026')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Desvincular' }));
    expect(screen.getByText('Parar de receber vagas no Telegram?')).toBeInTheDocument();
    // The safe choice is focused first.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus());
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByText('Parar de receber vagas no Telegram?')).not.toBeInTheDocument();
    expect(actions.unlink).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Desvincular' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sim, desvincular' }));
    expect(await screen.findByText('Não vinculado')).toBeInTheDocument();
    expect(actions.unlink).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent('Telegram desvinculado.');
    expect(screen.getByRole('button', { name: 'Vincular Telegram' })).toBeInTheDocument();
  });

  it('shows errors as alerts and unavailable state without link buttons', async () => {
    actions.create.mockResolvedValue({ status: 'error', message: 'Falha ao gerar.' });
    const view = render(<TelegramLinkPanel initialStatus={unlinked} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vincular Telegram' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Falha ao gerar.');
    view.unmount();
    render(<TelegramLinkPanel initialStatus={{ ...unlinked, available: false }} />);
    expect(screen.getByText('O Telegram não está configurado neste ambiente.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('reports an unexpected failure', async () => {
    actions.create.mockRejectedValue(new Error('boom'));
    render(<TelegramLinkPanel initialStatus={unlinked} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vincular Telegram' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível concluir');
    expect(screen.getByRole('button', { name: 'Vincular Telegram' })).toBeEnabled();
  });
});
