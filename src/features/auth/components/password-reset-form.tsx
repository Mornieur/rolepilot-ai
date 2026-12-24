'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button, Input, Spinner } from '@/components/feitoza-ui';
import { getSupabaseBrowserClient } from '@/features/auth/browser-supabase';
import { PendingLabel } from '@/components/pending-label';

type RecoveryState = 'checking' | 'ready' | 'invalid' | 'complete';
type RecoveryOutcome = 'ready' | 'invalid';
type BrowserSupabase = NonNullable<ReturnType<typeof getSupabaseBrowserClient>>;
const minimumPasswordLength = 8;

// Recovery codes and token hashes are single-use. React Strict Mode runs effects twice in
// development, so each link is verified once per page load and the outcome is shared.
const recoveryAttempts = new Map<string, Promise<RecoveryOutcome>>();

function once(key: string, verify: () => Promise<RecoveryOutcome>) {
  let attempt = recoveryAttempts.get(key);
  if (!attempt) {
    attempt = verify().catch((): RecoveryOutcome => 'invalid');
    recoveryAttempts.set(key, attempt);
  }
  return attempt;
}

async function exchangeRecoveryCode(supabase: BrowserSupabase, code: string) {
  // PKCE: only succeeds in the browser that requested the reset (it holds the code verifier).
  let recoveryEvent = false;
  const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY' && session) recoveryEvent = true;
  });
  try {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    return !error && recoveryEvent ? 'ready' : 'invalid';
  } finally {
    listener.subscription.unsubscribe();
  }
}

async function verifyRecoveryTokenHash(supabase: BrowserSupabase, tokenHash: string) {
  // Works on any device; requires the recovery e-mail template to send `token_hash`.
  const { data, error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type: 'recovery',
  });
  return !error && data.session ? 'ready' : 'invalid';
}

async function establishRecoverySession(supabase: BrowserSupabase): Promise<RecoveryOutcome> {
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const tokenHash = query.get('token_hash');
  const code = query.get('code');
  if (tokenHash && query.get('type') === 'recovery')
    return once(`token_hash:${tokenHash}`, () => verifyRecoveryTokenHash(supabase, tokenHash));
  if (code) return once(`code:${code}`, () => exchangeRecoveryCode(supabase, code));
  if (hash.get('type') === 'recovery') {
    const accessToken = hash.get('access_token');
    const refreshToken = hash.get('refresh_token');
    if (!accessToken || !refreshToken) return 'invalid';
    const { error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    return error ? 'invalid' : 'ready';
  }
  return 'invalid';
}

export function PasswordResetForm() {
  const [recovery, setRecovery] = useState<RecoveryState>('checking');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const configuredClient = getSupabaseBrowserClient();
    if (!configuredClient) {
      queueMicrotask(() => {
        setRecovery('invalid');
        setMessage('A redefinição de senha não está configurada neste ambiente.');
      });
      return;
    }
    let mounted = true;
    void establishRecoverySession(configuredClient)
      .catch((): RecoveryOutcome => 'invalid')
      .then((outcome) => {
        if (!mounted) return;
        if (outcome === 'ready') setRecovery('ready');
        else {
          setRecovery('invalid');
          setMessage(
            'Este link é inválido, expirou ou já foi usado. Solicite uma nova redefinição.',
          );
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.length < minimumPasswordLength) {
      setMessage(`A nova senha deve ter ao menos ${minimumPasswordLength} caracteres.`);
      return;
    }
    if (password !== confirmation) {
      setMessage('As senhas não coincidem.');
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setMessage('A redefinição de senha não está configurada neste ambiente.');
      return;
    }
    setPending(true);
    setMessage(null);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setPending(false);
      setMessage('Não foi possível alterar a senha. Solicite um novo link e tente novamente.');
      return;
    }
    await supabase.auth.signOut();
    setPending(false);
    setRecovery('complete');
    setMessage('Senha alterada com sucesso. Entre com a nova senha.');
  }

  if (recovery === 'checking')
    return (
      <p role="status" className="inline-flex items-center gap-2">
        <Spinner decorative size="sm" tone="inherit" />
        Validando link de redefinição…
      </p>
    );
  if (recovery === 'invalid')
    return (
      <>
        <p role="alert" className="text-sm text-danger-fg">
          {message}
        </p>
        <Link className="mt-4 inline-block text-sm text-link underline" href="/forgot-password">
          Solicitar novo link
        </Link>
      </>
    );
  if (recovery === 'complete')
    return (
      <>
        <p role="status" className="text-sm text-success-fg">
          {message}
        </p>
        <Link className="mt-4 inline-block text-sm text-link underline" href="/login">
          Ir para login
        </Link>
      </>
    );
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Input
        id="password"
        name="password"
        type="password"
        label="Nova senha"
        autoComplete="new-password"
        required
        fullWidth
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <Input
        id="password-confirmation"
        name="password-confirmation"
        type="password"
        label="Confirmar nova senha"
        autoComplete="new-password"
        required
        fullWidth
        value={confirmation}
        onChange={(event) => setConfirmation(event.target.value)}
      />
      {message && (
        <p role="alert" className="text-sm text-danger-fg">
          {message}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={pending}>
        <PendingLabel pending={pending} pendingText="Salvando…">
          Salvar nova senha
        </PendingLabel>
      </Button>
    </form>
  );
}
