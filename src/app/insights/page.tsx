import Link from 'next/link';
import { Alert, EmptyState } from '@/components/feitoza-ui';
import { PageContainer, PageContent, PageHeader } from '@/components/page-layout';
import { loadCandidateProfiles } from '@/features/profiles/server/load-profiles';
import { InsightsDashboard } from '@/features/job-insights/components/insights-dashboard';
import {
  InsightsClient,
  InsightsEmpty,
  InsightsFilters,
} from '@/features/job-insights/components/insights-client';
import { insightPeriodSchema } from '@/features/job-insights/periods';
import { selectAccessibleProfile } from '@/features/auth/policy';
import {
  JobInsightsDataError,
  loadJobInsights,
} from '@/features/job-insights/server/load-job-insights';
import { requirePageUser } from '@/features/auth/server/auth';

export const dynamic = 'force-dynamic';
export default async function InsightsPage({
  searchParams,
}: {
  searchParams: Promise<{ profileId?: string; period?: string; scope?: string }>;
}) {
  const currentUser = await requirePageUser();
  const [params, profiles] = await Promise.all([searchParams, loadCandidateProfiles(currentUser)]);
  if (profiles.error || !profiles.profiles)
    return (
      <PageContainer>
        <div className="mx-auto max-w-6xl">
          <Alert variant="danger" title="Perfis indisponíveis">
            {profiles.error ?? 'Tente novamente.'}
          </Alert>
        </div>
      </PageContainer>
    );
  const period = insightPeriodSchema.catch('30d').parse(params.period);
  const scope = params.scope === 'relevant' ? 'relevant' : 'all';
  const profile = selectAccessibleProfile(profiles.profiles, params.profileId);
  const profileId = profile?.id;
  let insight = null;
  let error: string | null = params.profileId && !profile ? 'Perfil indisponível.' : null;
  if (profileId)
    try {
      insight = await loadJobInsights(profileId, period, scope);
    } catch (caught) {
      error =
        caught instanceof JobInsightsDataError
          ? caught.message
          : 'A visão geral está indisponível neste momento.';
    }
  return (
    <PageContainer>
      <PageContent>
        <PageHeader
          title="Visão geral das vagas coletadas"
          description="Visão descritiva das vagas coletadas e das suas decisões explícitas; não representa todo o mercado."
          actions={
            <Link
              href="/"
              className="text-sm rounded-sm font-medium text-link underline underline-offset-4 transition-colors duration-150 hover:text-primary-hover focus-ring"
            >
              Voltar ao início
            </Link>
          }
        />
        <InsightsClient>
          {profiles.profiles.length ? (
            <InsightsFilters
              profiles={profiles.profiles}
              profileId={profileId}
              period={period}
              scope={scope}
            />
          ) : (
            <EmptyState
              className="mt-6"
              title="Crie um perfil primeiro"
              description="Um perfil é necessário antes de consultar a visão geral das vagas coletadas."
            />
          )}
          {error && (
            <Alert className="mt-6" variant="danger" title="Visão geral indisponível" role="alert">
              {error}
            </Alert>
          )}
          {insight &&
            (insight.sampleSize ? (
              <InsightsDashboard insight={insight} scope={scope} />
            ) : (
              <InsightsEmpty />
            ))}
        </InsightsClient>
      </PageContent>
    </PageContainer>
  );
}
