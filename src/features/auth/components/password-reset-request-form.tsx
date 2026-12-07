'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Input } from '@/components/feitoza-ui';
import { getSupabaseBrowserClient } from '@/features/auth/browser-supabase';

type RequestState = 'idle' | 'error' | 'success';

export function PasswordResetRequestForm() {
  const router = useRouter();
  const [state, setState] = useState<RequestState>('idle');
  const [message, setMessage] = useState<string>();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (state !== 'success') return;
    const timeout = window.setTimeout(() => router.replace('/login'), 3500);
    return () => window.clearTimeout(timeout);
  }, [router, state]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get('email');
    if (typeof email !== 'string' || !event.currentTarget.checkValidity()) {
      setState('error');
      setMessage('Informe um e-mail válido.');
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setState('error');
      setMessage('A recuperação de senha não está configurada neste ambiente.');
      return;
    }
    setPending(true);
    setState('idle');
    setMessage(undefined);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setPending(false);
    if (error) {
      setState('error');
      setMessage('Não foi possível solicitar a redefinição agora. Tente novamente.');
      return;
    }
    setState('success');
    setMessage('Se este e-mail estiver cadastrado, enviaremos um link de redefinição.');
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Input
        id="email"
        name="email"
        type="email"
        label="E-mail"
        autoComplete="email"
        required
        fullWidth
      />
      {state !== 'idle' && (
        <div
          role={state === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          className={
            state === 'error'
              ? 'text-sm text-red-700 dark:text-red-300'
              : 'rounded-md bg-emerald-50 p-3 text-sm text-emerald-800 shadow-sm dark:bg-emerald-950 dark:text-emerald-200'
          }
        >
          {message}
          {state === 'success' && (
            <span className="block mt-1">Você será redirecionada ao login.</span>
          )}
        </div>
      )}
      <Button type="submit" className="w-full" disabled={pending || state === 'success'}>
        {pending ? 'Enviando…' : 'Enviar link de redefinição'}
      </Button>
    </form>
  );
}
