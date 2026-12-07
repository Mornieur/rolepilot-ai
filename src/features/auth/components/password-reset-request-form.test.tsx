import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const deps = vi.hoisted(() => ({ resetPasswordForEmail: vi.fn(), replace: vi.fn() }));

vi.mock('@/features/auth/browser-supabase', () => ({
  getSupabaseBrowserClient: () => ({
    auth: { resetPasswordForEmail: deps.resetPasswordForEmail },
  }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: deps.replace }) }));

import { PasswordResetRequestForm } from './password-reset-request-form';

describe('PasswordResetRequestForm', () => {
  beforeEach(() => {
    // Testing Library's waitFor polls with timers; let fake time follow real time so it can resolve.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    deps.resetPasswordForEmail.mockReset().mockResolvedValue({ error: null });
    deps.replace.mockReset();
  });

  afterEach(() => vi.useRealTimers());

  it('uses the current origin reset route and returns to login after confirmation', async () => {
    render(<PasswordResetRequestForm />);
    fireEvent.change(screen.getByRole('textbox', { name: 'E-mail' }), {
      target: { value: 'maria@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar link de redefinição' }));

    await waitFor(() =>
      expect(deps.resetPasswordForEmail).toHaveBeenCalledWith('maria@example.com', {
        redirectTo: `${window.location.origin}/reset-password`,
      }),
    );
    expect(
      screen.getByText('Se este e-mail estiver cadastrado, enviaremos um link de redefinição.'),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Enviar link de redefinição' })).toBeDisabled();
    expect(deps.replace).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(3500);
    expect(deps.replace).toHaveBeenCalledWith('/login');
  });
});
