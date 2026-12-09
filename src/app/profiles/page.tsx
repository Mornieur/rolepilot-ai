import { ProfileManager } from '@/features/profiles/components/profile-manager';
import { loadCandidateProfiles } from '@/features/profiles/server/load-profiles';
import Link from 'next/link';
import { requirePageUser } from '@/features/auth/server/auth';

export const dynamic = 'force-dynamic';

export default async function ProfilesPage() {
  const result = await loadCandidateProfiles(await requirePageUser());
  if (result.error !== null)
    return (
      <main className="min-h-screen bg-canvas px-4 py-12 text-fg">
        <div className="mx-auto max-w-xl rounded-lg border border-danger-line bg-surface p-6">
          <h1 className="text-2xl font-semibold">Perfis de candidatura indisponíveis</h1>
          <p className="mt-3 text-fg-muted">{result.error}</p>
          <Link
            href="/"
            className="mt-5 inline-block font-medium text-link underline underline-offset-4"
          >
            Voltar ao início
          </Link>
        </div>
      </main>
    );
  return <ProfileManager profiles={result.profiles} />;
}
