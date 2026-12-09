import Link from 'next/link';
import { Alert, Button, EmptyState, Select, Surface } from '@/components/feitoza-ui';
import { PageContainer, PageContent, PageHeader } from '@/components/page-layout';
import { SectionFailureNotice } from '@/components/section-failure';
import { EvaluationResults } from '@/features/job-evaluation/components/evaluation-results';
import { loadEvaluation, type EvaluationView } from '@/features/job-evaluation/load-evaluation';
import { loadCandidateProfiles } from '@/features/profiles/server/load-profiles';
import { loadTargetCompanies } from '@/features/companies/server/load-companies';
import { requirePageUser } from '@/features/auth/server/auth';
import { getSupabaseUserClient } from '@/features/auth/server/user-client';

export const dynamic = 'force-dynamic';

export default async function EvaluateJobsPage({
  searchParams,
}: {
  searchParams: Promise<{ profileId?: string; closed?: string }>;
}) {
  const currentUser = await requirePageUser();
  const [{ profileId, closed }, profiles, companies] = await Promise.all([
    searchParams,
    loadCandidateProfiles(currentUser),
    loadTargetCompanies(),
  ]);
  if (profiles.error || !profiles.profiles)
    return (
      <PageContainer>
        <div className="mx-auto max-w-5xl">
          <Alert variant="danger" title="Configuração de perfis indisponível">
            {profiles.error ?? 'Tente novamente.'}
          </Alert>
        </div>
      </PageContainer>
    );

  let view: EvaluationView | null = null;
  let error: string | null = null;
  const profile = profiles.profiles.find((candidate) => candidate.id === profileId);
  if (profileId) {
    if (!profile) error = 'Perfil indisponível. Selecione um dos seus perfis e tente novamente.';
    else {
      const client = await getSupabaseUserClient();
      view = await loadEvaluation(profile, { includeClosed: closed === '1', client });
    }
  }

  const companyNames = Object.fromEntries(
    (companies.companies ?? []).map((company) => [company.id, company.name]),
  );
  return (
    <PageContainer>
      <PageContent>
        <PageHeader
          title="Avaliar vagas"
          description="Priorize oportunidades compatíveis, registre sua decisão e use a análise manual do Gemini quando precisar."
          actions={
            <Link
              href="/jobs"
              className="text-sm font-medium text-sky-700 underline underline-offset-4 focus:outline-none focus:ring-2 focus:ring-sky-400 dark:text-cyan-300"
            >
              Voltar às vagas
            </Link>
          }
        />
        {profiles.profiles.length === 0 ? (
          <EmptyState
            className="mt-6"
            title="Crie um perfil primeiro"
            description="Um perfil é necessário antes de avaliar as vagas coletadas."
            action={
              <Link
                href="/profiles"
                className="text-sm font-medium text-sky-700 underline underline-offset-4 dark:text-cyan-300"
              >
                Gerenciar perfis
              </Link>
            }
          />
        ) : (
          <Surface className="mt-6 p-5">
            <form className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1">
                <Select
                  id="profileId"
                  name="profileId"
                  label="Perfil"
                  defaultValue={profileId}
                  fullWidth
                >
                  <option value="">Escolha um perfil</option>
                  {profiles.profiles.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.name}
                    </option>
                  ))}
                </Select>
              </div>
              <Button type="submit" className="w-full sm:w-auto">
                Avaliar vagas
              </Button>
            </form>
          </Surface>
        )}
        {!profileId && profiles.profiles.length > 0 && (
          <EmptyState
            className="mt-6"
            title="Escolha um perfil para começar"
            description="A avaliação usa apenas regras determinísticas; ela não chama o Gemini nem envia candidaturas."
          />
        )}
        {error && (
          <Alert className="mt-4" variant="danger" title="Avaliação indisponível" role="alert">
            {error}
          </Alert>
        )}
        {view && (
          <EvaluationRegion view={view} profileId={profile?.id} companyNames={companyNames} />
        )}
      </PageContent>
    </PageContainer>
  );
}

function EvaluationRegion({
  view,
  profileId,
  companyNames,
}: {
  view: EvaluationView;
  profileId?: string;
  companyNames: Record<string, string>;
}) {
  const { ranking, decisions, analyses } = view;
  if (!ranking.ok)
    return (
      <section className="mt-8" aria-label="Resultados da avaliação">
        <SectionFailureNotice failure={ranking.failure} what="a avaliação das vagas" />
      </section>
    );
  return (
    <>
      {decisions && !decisions.ok && (
        <SectionFailureNotice
          className="mt-6"
          failure={decisions.failure}
          what="as suas decisões"
          note="Decisões indisponíveis — as vagas aparecem sem a sua decisão até recarregar."
        />
      )}
      {analyses && !analyses.ok && (
        <SectionFailureNotice
          className="mt-4"
          failure={analyses.failure}
          what="as análises anteriores"
          note="Análises anteriores indisponíveis — o estado delas não é mostrado até recarregar."
        />
      )}
      <EvaluationResults
        results={ranking.data.results}
        statuses={decisions?.ok ? decisions.data.statuses : {}}
        decisionsUnavailable={decisions ? !decisions.ok : false}
        unknownJobIds={decisions?.ok ? decisions.data.unknownJobIds : []}
        latestAnalyses={analyses?.ok ? analyses.data : {}}
        analysesUnavailable={analyses ? !analyses.ok : false}
        companyNames={companyNames}
        profileId={profileId}
        closedCount={ranking.data.closedCount}
        includeClosed={ranking.data.includeClosed}
      />
    </>
  );
}
