import { Alert, EmptyState, Surface } from '@/components/feitoza-ui';
import { PageContainer, PageContent, PageHeader } from '@/components/page-layout';
import { selectAccessibleProfile } from '@/features/auth/policy';
import { requirePageUser } from '@/features/auth/server/auth';
import { listManualJobsForProfile } from '@/features/jobs/server/persisted-jobs';
import { LinkedInSearches } from '@/features/manual-jobs/components/linkedin-searches';
import { ManualJobForm } from '@/features/manual-jobs/components/manual-job-form';
import { ManualJobList } from '@/features/manual-jobs/components/manual-job-list';
import { InboxProfileSelector } from '@/features/opportunity-inbox/components/inbox-profile-selector';
import { loadCandidateProfiles } from '@/features/profiles/server/load-profiles';

export const dynamic = 'force-dynamic';

export default async function ManualJobsPage({
  searchParams,
}: {
  searchParams: Promise<{ profileId?: string }>;
}) {
  const currentUser = await requirePageUser();
  const [params, profiles] = await Promise.all([searchParams, loadCandidateProfiles(currentUser)]);
  if (profiles.error || !profiles.profiles)
    return (
      <PageContainer>
        <Alert variant="danger" title="Perfis indisponíveis">
          {profiles.error ?? 'Tente novamente.'}
        </Alert>
      </PageContainer>
    );
  const profile = selectAccessibleProfile(profiles.profiles, params.profileId);
  let jobs = null;
  let loadError = params.profileId && !profile ? 'Perfil indisponível.' : null;
  if (profile)
    try {
      jobs = await listManualJobsForProfile(profile.id);
    } catch {
      loadError = 'As vagas adicionadas não puderam ser carregadas.';
    }
  return (
    <PageContainer>
      <PageContent>
        <PageHeader
          title="Adicionar vaga"
          description="Registre uma vaga vista no LinkedIn, no Indeed ou em outro site. O RolePilot não acessa esses sites: copie o link e o texto da vaga."
        />
        {profiles.profiles.length ? (
          <Surface className="mt-6 p-5">
            <InboxProfileSelector
              profiles={profiles.profiles.map(({ id, name }) => ({ id, name }))}
              profileId={profile?.id}
              basePath="/jobs/manual"
            />
          </Surface>
        ) : (
          <EmptyState
            className="mt-6"
            title="Crie um perfil primeiro"
            description="A vaga é salva em um perfil e avaliada com os critérios dele."
          />
        )}
        {loadError && (
          <Alert className="mt-6" variant="danger" title="Vagas indisponíveis" role="alert">
            {loadError}
          </Alert>
        )}
        {profile && (
          <>
            <LinkedInSearches profile={profile} />
            <Surface className="mt-6 p-5">
              <h2 className="mb-4 text-lg font-semibold">Nova vaga para {profile.name}</h2>
              <ManualJobForm profileId={profile.id} />
            </Surface>
            {jobs && (
              <section className="mt-8" aria-labelledby="manual-jobs-heading">
                <h2 id="manual-jobs-heading" className="mb-4 text-lg font-semibold">
                  Vagas adicionadas
                </h2>
                <ManualJobList profile={profile} jobs={jobs} />
              </section>
            )}
          </>
        )}
      </PageContent>
    </PageContainer>
  );
}
