import Link from 'next/link';

import { requirePageUser } from '@/features/auth/server/auth';
import { getSupabaseUserClient } from '@/features/auth/server/user-client';
import { listTargetCompanies } from '@/features/companies/server/target-companies';
import { loadHomeProfileSummary, loadLastCollection } from '@/features/home/server/load-home';
import { Dashboard } from '@/features/jobs/components/dashboard';
import { loadCandidateProfiles } from '@/features/profiles/server/load-profiles';
import { loadSection } from '@/lib/diagnostics';

export const dynamic = 'force-dynamic';

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ profileId?: string }>;
}) {
  const { profileId } = await searchParams;
  const currentUser = await requirePageUser();
  const profileResult = await loadCandidateProfiles(currentUser);
  if (profileResult.error !== null)
    return (
      <main className="min-h-screen bg-slate-50 px-4 py-12 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <div className="mx-auto max-w-xl rounded-lg border border-red-200 bg-white p-6 dark:border-red-900 dark:bg-slate-900">
          <p className="text-sm font-semibold tracking-[0.18em] text-blue-700 dark:text-cyan-300 uppercase">
            RolePilot AI
          </p>
          <h1 className="mt-3 text-2xl font-semibold">Início indisponível</h1>
          <p className="mt-3 text-slate-600 dark:text-slate-300">{profileResult.error}</p>
          <Link
            href="/profiles"
            className="mt-5 inline-block font-medium text-blue-700 dark:text-cyan-300 underline underline-offset-4"
          >
            Gerenciar perfis
          </Link>
        </div>
      </main>
    );
  const selected =
    profileResult.profiles.find((profile) => profile.id === profileId) ?? profileResult.profiles[0];
  const client = await getSupabaseUserClient();
  // Each section is independent: one failing never blanks the others.
  const [summaryEntries, companies, lastCollection] = await Promise.all([
    // Only the selected profile: an admin sees every profile and each summary reads all its jobs.
    selected
      ? loadHomeProfileSummary(selected, client).then(
          (summary) => [[selected.id, summary]] as const,
        )
      : Promise.resolve([] as const),
    loadSection('carregar empresas', async () => {
      const list = await listTargetCompanies();
      return { total: list.length, enabled: list.filter((company) => company.enabled).length };
    }),
    loadLastCollection(client),
  ]);
  return (
    <Dashboard
      profiles={profileResult.profiles}
      summaries={Object.fromEntries(summaryEntries)}
      companies={companies}
      lastCollection={lastCollection}
      selectedProfileId={selected?.id}
    />
  );
}
