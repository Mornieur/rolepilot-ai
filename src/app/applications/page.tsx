import Link from 'next/link';
import { Alert, EmptyState, Surface } from '@/components/feitoza-ui';
import { PageContainer, PageContent, PageHeader } from '@/components/page-layout';
import { ApplicationCard } from '@/features/applications/components/application-card';
import {
  ApplicationTrackingDataError,
  listTrackedApplications,
} from '@/features/applications/server/applications';
import {
  applicationStageLabels,
  applicationStages,
  isApplicationStage,
  type TrackedApplication,
} from '@/features/applications/types';
import { selectAccessibleProfile } from '@/features/auth/policy';
import { requirePageUser } from '@/features/auth/server/auth';
import { InboxProfileSelector } from '@/features/opportunity-inbox/components/inbox-profile-selector';
import { loadCandidateProfiles } from '@/features/profiles/server/load-profiles';

export const dynamic = 'force-dynamic';

const linkClass =
  'rounded-sm text-link underline underline-offset-4 transition-colors duration-150 hover:text-primary-hover focus-ring';

export default async function ApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ profileId?: string; stage?: string }>;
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
  let loadError = params.profileId && !profile ? 'Perfil indisponível.' : null;
  let applications: TrackedApplication[] | null = null;
  if (profile)
    try {
      applications = await listTrackedApplications(profile.id);
    } catch (caught) {
      loadError =
        caught instanceof ApplicationTrackingDataError
          ? caught.message
          : 'As candidaturas estão indisponíveis neste momento.';
    }
  const stageFilter = isApplicationStage(params.stage) ? params.stage : null;
  const visible = applications?.filter((item) => !stageFilter || item.stage === stageFilter) ?? [];
  const hrefFor = (stage: string | null) => {
    const query = new URLSearchParams();
    if (profile) query.set('profileId', profile.id);
    if (stage) query.set('stage', stage);
    const text = query.toString();
    return text ? `/applications?${text}` : '/applications';
  };
  return (
    <PageContainer>
      <PageContent>
        <PageHeader
          title="Candidaturas"
          description="Acompanhe cada candidatura que você enviou."
        />
        {profiles.profiles.length ? (
          <Surface className="mt-6 p-5">
            <InboxProfileSelector
              profiles={profiles.profiles.map(({ id, name }) => ({ id, name }))}
              profileId={profile?.id}
              basePath="/applications"
            />
          </Surface>
        ) : (
          <EmptyState
            className="mt-6"
            title="Crie um perfil primeiro"
            description="Um perfil é necessário antes de acompanhar candidaturas."
          />
        )}
        {loadError && (
          <Alert className="mt-6" variant="danger" title="Candidaturas indisponíveis" role="alert">
            {loadError}
          </Alert>
        )}
        {profile && applications && applications.length === 0 && (
          <EmptyState
            className="mt-6"
            title="Nenhuma candidatura"
            description="Você ainda não registrou candidaturas. Quando marcar uma vaga como candidatada, ela aparece aqui."
            action={
              <Link
                href={`/inbox?profileId=${encodeURIComponent(profile.id)}`}
                className={linkClass}
              >
                Ir para a Caixa
              </Link>
            }
          />
        )}
        {profile && applications && applications.length > 0 && (
          <section className="mt-6" aria-labelledby="applications-heading">
            <h2 id="applications-heading" className="sr-only">
              Suas candidaturas
            </h2>
            <nav aria-label="Filtrar por etapa">
              <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                {[null, ...applicationStages].map((stage) => {
                  const count = stage
                    ? applications.filter((item) => item.stage === stage).length
                    : applications.length;
                  const current = stage === stageFilter;
                  return (
                    <li key={stage ?? 'all'}>
                      <Link
                        href={hrefFor(stage)}
                        aria-current={current ? 'page' : undefined}
                        className={`${linkClass} ${current ? 'font-semibold' : ''}`}
                      >
                        {stage ? applicationStageLabels[stage] : 'Todas'} ({count})
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
            {visible.length === 0 ? (
              <p className="mt-6 text-sm">
                Nenhuma candidatura nesta etapa.{' '}
                <Link href={hrefFor(null)} className={linkClass}>
                  Limpar filtro
                </Link>
              </p>
            ) : (
              <ul className="mt-6 grid gap-4">
                {visible.map((application) => (
                  <li key={application.id}>
                    <ApplicationCard application={application} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </PageContent>
    </PageContainer>
  );
}
