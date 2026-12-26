import { redirect } from 'next/navigation';
import { Surface } from '@/components/feitoza-ui';
import { LoginForm } from '@/features/auth/components/login-form';
import { safeNextPath } from '@/features/auth/session-cookies';
import { getCurrentUser } from '@/features/auth/server/auth';
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const next = safeNextPath((await searchParams).next);
  if (await getCurrentUser()) redirect(next);
  return (
    <main className="flex min-h-screen items-center bg-canvas px-4">
      <Surface className="mx-auto w-full max-w-md p-6">
        <h1 className="text-2xl font-semibold">Entrar no RolePilot</h1>
        <p className="mt-2 text-sm text-fg-muted">Use a conta criada pela administração.</p>
        <div className="mt-6">
          <LoginForm next={next} />
        </div>
      </Surface>
    </main>
  );
}
