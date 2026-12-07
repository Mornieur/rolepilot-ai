import { Surface } from '@/components/feitoza-ui';
import { PasswordResetForm } from '@/features/auth/components/password-reset-form';

export default function ResetPasswordPage() {
  return (
    <main className="flex min-h-screen items-center bg-slate-50 px-4 dark:bg-slate-950">
      <Surface className="mx-auto w-full max-w-md p-6">
        <h1 className="text-2xl font-semibold">Escolha uma nova senha</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Use o link recebido por e-mail para continuar.
        </p>
        <div className="mt-6">
          <PasswordResetForm />
        </div>
      </Surface>
    </main>
  );
}
