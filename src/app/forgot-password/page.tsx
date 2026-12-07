import Link from 'next/link';
import { Surface } from '@/components/feitoza-ui';
import { PasswordResetRequestForm } from '@/features/auth/components/password-reset-request-form';

export default function ForgotPasswordPage() {
  return (
    <main className="flex min-h-screen items-center bg-slate-50 px-4 dark:bg-slate-950">
      <Surface className="mx-auto w-full max-w-md p-6">
        <h1 className="text-2xl font-semibold">Redefinir senha</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Enviaremos um link para você escolher uma nova senha.
        </p>
        <div className="mt-6">
          <PasswordResetRequestForm />
        </div>
        <Link
          className="mt-6 inline-block text-sm text-sky-700 underline dark:text-cyan-300"
          href="/login"
        >
          Voltar para login
        </Link>
      </Surface>
    </main>
  );
}
