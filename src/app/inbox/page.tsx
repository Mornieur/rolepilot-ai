import Link from 'next/link';
import { Alert, EmptyState, Surface } from '@/components/feitoza-ui';
import { PageContainer, PageContent, PageHeader } from '@/components/page-layout';
import { selectAccessibleProfile } from '@/features/auth/policy';
import { requirePageUser } from '@/features/auth/server/auth';
import { OpportunityInbox } from '@/features/opportunity-inbox/components/opportunity-inbox';
import { InboxProfileSelector } from '@/features/opportunity-inbox/components/inbox-profile-selector';
import { loadOpportunityInbox } from '@/features/opportunity-inbox/server/load-opportunity-inbox';
import { getSupabaseUserClient } from '@/features/auth/server/user-client';
import { SectionFailureNotice } from '@/components/section-failure';
import { loadSection } from '@/lib/diagnostics';
import { loadCandidateProfiles } from '@/features/profiles/server/load-profiles';

export const dynamic = 'force-dynamic';

export default async function InboxPage({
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
  const error = params.profileId && !profile ? 'Perfil indisponível.' : null;
  const inbox = profile
    ? await loadSection('carregar a Caixa de oportunidades', async () =>
        loadOpportunityInbox(profile, new Date(), await getSupabaseUserClient()),
      )
    : null;
  return (
    <PageContainer>
      <PageContent>
        <PageHeader
          title="Caixa de oportunidades"
          description="Vagas atuais e compatíveis que merecem sua atenção agora."
          actions={
            <Link
              href="/jobs/evaluate"
              className="text-sm rounded-sm font-medium text-link underline underline-offset-4 transition-colors duration-150 hover:text-primary-hover focus-ring"
            >
              Avaliar vagas
            </Link>
          }
        />
        {profiles.profiles.length ? (
          <Surface className="mt-6 p-5">
            <InboxProfileSelector
              profiles={profiles.profiles.map(({ id, name }) => ({ id, name }))}
              profileId={profile?.id}
            />
          </Surface>
        ) : (
          <EmptyState
            className="mt-6"
            title="Crie um perfil primeiro"
            description="Um perfil é necessário antes de abrir a Caixa de oportunidades."
          />
        )}
        {error && (
          <Alert
            className="mt-6"
            variant="danger"
            title="Caixa de oportunidades indisponível"
            role="alert"
          >
            {error}
          </Alert>
        )}
        {inbox && !inbox.ok && (
          <SectionFailureNotice
            className="mt-6"
            failure={inbox.failure}
            what="a Caixa de oportunidades"
          />
        )}
        {profile && inbox?.ok && (
          <OpportunityInbox
            profileId={profile.id}
            opportunities={inbox.data.opportunities}
            summary={inbox.data.summary}
          />
        )}
      </PageContent>
    </PageContainer>
  );
}
