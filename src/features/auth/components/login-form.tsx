'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { Button, Input } from '@/components/feitoza-ui';
import { useKeptForm } from '@/components/use-kept-form';
import { loginAction, type LoginActionState } from '@/features/auth/actions';
const initial: LoginActionState = { status: 'idle' };
export function LoginForm({ next = '/' }: { next?: string }) {
  const [state, action, pending] = useActionState(loginAction, initial);
  const form = useKeptForm(state, action);
  return (
    <form {...form} action={action} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <Input
        id="email"
        name="email"
        type="email"
        label="E-mail"
        autoComplete="email"
        required
        fullWidth
      />
      <Input
        id="password"
        name="password"
        type="password"
        label="Senha"
        autoComplete="current-password"
        required
        fullWidth
      />
      {state.status === 'error' && (
        <p role="alert" className="text-sm text-danger-fg">
          {state.message}
        </p>
      )}
      <Button type="submit" className="w-full" loading={pending}>
        {pending ? 'Entrando…' : 'Entrar'}
      </Button>
      <Link href="/forgot-password" className="block text-center text-sm text-link underline">
        Esqueci minha senha
      </Link>
    </form>
  );
}
