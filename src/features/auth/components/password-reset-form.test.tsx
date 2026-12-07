import { StrictMode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Listener = (event: string, session: unknown) => void | Promise<void>;

const deps = vi.hoisted(() => ({
  listeners: new Set<Listener>(),
  exchangeCodeForSession: vi.fn(),
  verifyOtp: vi.fn(),
  setSession: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('@/features/auth/browser-supabase', () => ({
  getSupabaseBrowserClient: () => ({
    auth: {
      onAuthStateChange: (callback: Listener) => {
        deps.listeners.add(callback);
        return { data: { subscription: { unsubscribe: () => deps.listeners.delete(callback) } } };
      },
      exchangeCodeForSession: deps.exchangeCodeForSession,
      verifyOtp: deps.verifyOtp,
      setSession: deps.setSession,
      updateUser: deps.updateUser,
      signOut: deps.signOut,
    },
  }),
}));

import { PasswordResetForm } from './password-reset-form';

const session = { access_token: 'access', refresh_token: 'refresh' };
const invalidLink = 'Este link é inválido, expirou ou já foi usado. Solicite uma nova redefinição.';

async function notify(event: string) {
  await Promise.all([...deps.listeners].map((listener) => listener(event, session)));
}

function visit(path: string) {
  window.history.replaceState({}, '', path);
}

describe('PasswordResetForm', () => {
  beforeEach(() => {
    deps.listeners.clear();
    deps.exchangeCodeForSession.mockReset().mockImplementation(async () => {
      await notify('PASSWORD_RECOVERY');
      return { data: { session, user: {} }, error: null };
    });
    deps.verifyOtp.mockReset().mockResolvedValue({ data: { session, user: {} }, error: null });
    deps.setSession.mockReset().mockResolvedValue({ data: { session }, error: null });
    deps.updateUser.mockReset().mockResolvedValue({ data: { user: {} }, error: null });
    deps.signOut.mockReset().mockResolvedValue({ error: null });
  });

  it('exchanges a PKCE recovery code once under Strict Mode and shows the form', async () => {
    visit('/reset-password?code=strict-mode-code');
    render(
      <StrictMode>
        <PasswordResetForm />
      </StrictMode>,
    );

    expect(await screen.findByLabelText(/^Nova senha/)).toBeVisible();
    expect(deps.exchangeCodeForSession).toHaveBeenCalledTimes(1);
    expect(deps.exchangeCodeForSession).toHaveBeenCalledWith('strict-mode-code');
    expect(screen.queryByText(invalidLink)).not.toBeInTheDocument();
  });

  it('rejects a code that does not start a password recovery session', async () => {
    deps.exchangeCodeForSession.mockImplementation(async () => {
      await notify('SIGNED_IN');
      return { data: { session, user: {} }, error: null };
    });
    visit('/reset-password?code=signin-code');
    render(<PasswordResetForm />);

    expect(await screen.findByText(invalidLink)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Solicitar novo link' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
  });

  it('shows the invalid state when the code exchange fails', async () => {
    deps.exchangeCodeForSession.mockResolvedValue({
      data: { session: null, user: null },
      error: { message: 'code verifier missing' },
    });
    visit('/reset-password?code=other-browser-code');
    render(<PasswordResetForm />);

    expect(await screen.findByText(invalidLink)).toBeVisible();
  });

  it('verifies a recovery token hash without a PKCE code exchange', async () => {
    visit('/reset-password?token_hash=hashed-token&type=recovery');
    render(<PasswordResetForm />);

    expect(await screen.findByLabelText(/^Nova senha/)).toBeVisible();
    expect(deps.verifyOtp).toHaveBeenCalledWith({ token_hash: 'hashed-token', type: 'recovery' });
    expect(deps.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it('treats a link without recovery parameters as invalid', async () => {
    visit('/reset-password');
    render(<PasswordResetForm />);

    expect(await screen.findByText(invalidLink)).toBeVisible();
    expect(deps.exchangeCodeForSession).not.toHaveBeenCalled();
    expect(deps.verifyOtp).not.toHaveBeenCalled();
  });

  it('updates the password and signs out after a valid recovery', async () => {
    visit('/reset-password?token_hash=update-token&type=recovery');
    render(<PasswordResetForm />);

    fireEvent.change(await screen.findByLabelText(/^Nova senha/), {
      target: { value: 'nova-senha-segura' },
    });
    fireEvent.change(screen.getByLabelText(/^Confirmar nova senha/), {
      target: { value: 'nova-senha-segura' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }));

    await waitFor(() =>
      expect(screen.getByText('Senha alterada com sucesso. Entre com a nova senha.')).toBeVisible(),
    );
    expect(deps.updateUser).toHaveBeenCalledWith({ password: 'nova-senha-segura' });
    expect(deps.signOut).toHaveBeenCalled();
  });
});
