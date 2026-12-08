import { beforeEach, describe, expect, it, vi } from 'vitest';

const deps = vi.hoisted(() => {
  class AuthenticationRequiredError extends Error {}
  return {
    AuthenticationRequiredError,
    user: vi.fn(),
    create: vi.fn(),
    unlink: vi.fn(),
    status: vi.fn(),
    available: vi.fn(),
    revalidate: vi.fn(),
  };
});
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: deps.revalidate }));
vi.mock('@/features/auth/server/auth', () => ({
  AuthenticationRequiredError: deps.AuthenticationRequiredError,
  requireCurrentUser: deps.user,
}));
vi.mock('@/features/telegram-link/server/links', () => ({
  createTelegramLinkCode: deps.create,
  unlinkTelegram: deps.unlink,
  getTelegramLinkStatus: deps.status,
  isTelegramAvailable: deps.available,
}));
import {
  createTelegramLinkAction,
  refreshTelegramStatusAction,
  unlinkTelegramAction,
} from './actions';
import { initialTelegramLinkActionState } from './action-state';

const linked = { linked: true, linkedAt: '2026-12-10T00:00:00Z', available: true };
const notLinked = { linked: false, linkedAt: null, available: true };
const form = (extra: Record<string, string> = {}) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(extra)) data.set(key, value);
  return data;
};

describe('telegram link actions', () => {
  beforeEach(() => {
    for (const mock of [deps.create, deps.unlink, deps.revalidate]) mock.mockReset();
    deps.user.mockResolvedValue({ id: 'me', role: 'user' });
    deps.available.mockReturnValue(true);
    deps.status.mockResolvedValue(notLinked);
  });

  it('creates a link for the signed-in user and ignores any user id in the form', async () => {
    deps.create.mockResolvedValue({ url: 'https://t.me/bot?start=x', expiresAt: '2026-12-11' });
    const state = await createTelegramLinkAction(
      initialTelegramLinkActionState,
      form({ userId: 'someone-else', user_id: 'someone-else' }),
    );
    expect(deps.create).toHaveBeenCalledWith('me');
    expect(state).toEqual({
      status: 'success',
      message:
        'Este link vale por 10 minutos e funciona uma vez. Gerar um novo cancela o anterior.',
      link: { url: 'https://t.me/bot?start=x', expiresAt: '2026-12-11' },
      linkStatus: notLinked,
    });
    expect(deps.revalidate).toHaveBeenCalledWith('/settings');
  });

  it('lets an admin link only their own account', async () => {
    deps.user.mockResolvedValue({ id: 'admin-1', role: 'admin' });
    deps.create.mockResolvedValue({ url: 'u', expiresAt: 'e' });
    await createTelegramLinkAction(initialTelegramLinkActionState, form({ userId: 'other' }));
    expect(deps.create).toHaveBeenCalledWith('admin-1');
  });

  it('reports an unavailable environment without creating a code', async () => {
    deps.available.mockReturnValue(false);
    const state = await createTelegramLinkAction(initialTelegramLinkActionState, form());
    expect(state).toMatchObject({
      status: 'error',
      message: 'O Telegram não está configurado neste ambiente.',
    });
    expect(deps.create).not.toHaveBeenCalled();
  });

  it('returns a controlled error when the code cannot be created', async () => {
    deps.create.mockRejectedValue(new Error('database detail'));
    const state = await createTelegramLinkAction(initialTelegramLinkActionState, form());
    expect(state).toMatchObject({
      status: 'error',
      message: 'Não foi possível gerar o link. Tente de novo.',
    });
    expect(JSON.stringify(state)).not.toContain('database detail');
  });

  it('asks an anonymous visitor to sign in', async () => {
    deps.user.mockRejectedValue(new deps.AuthenticationRequiredError());
    const state = await createTelegramLinkAction(initialTelegramLinkActionState, form());
    expect(state.status).toBe('error');
    expect(state.message).toContain('login');
    expect(deps.create).not.toHaveBeenCalled();
  });

  it('unlinks the signed-in user only', async () => {
    deps.unlink.mockResolvedValue(undefined);
    const state = await unlinkTelegramAction(initialTelegramLinkActionState, form({ userId: 'x' }));
    expect(deps.unlink).toHaveBeenCalledWith('me');
    expect(state).toMatchObject({
      status: 'success',
      message: 'Telegram desvinculado. Os envios foram interrompidos.',
      linkStatus: notLinked,
    });
  });

  it('returns a controlled error when unlinking fails', async () => {
    deps.unlink.mockRejectedValue(new Error('x'));
    await expect(
      unlinkTelegramAction(initialTelegramLinkActionState, form()),
    ).resolves.toMatchObject({ status: 'error' });
  });

  it('refreshes the persisted status of the signed-in user', async () => {
    deps.status.mockResolvedValue(linked);
    await expect(
      refreshTelegramStatusAction(initialTelegramLinkActionState, form({ userId: 'x' })),
    ).resolves.toEqual({
      status: 'success',
      message: 'Telegram vinculado. Você receberá as novas vagas dos seus perfis.',
      linkStatus: linked,
    });
    expect(deps.status).toHaveBeenCalledWith('me');
    deps.status.mockResolvedValue(notLinked);
    await expect(
      refreshTelegramStatusAction(initialTelegramLinkActionState, form()),
    ).resolves.toMatchObject({
      message: 'Ainda não vinculado. Toque em Iniciar no Telegram e atualize.',
      linkStatus: notLinked,
    });
  });
});
