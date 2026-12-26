import Link from 'next/link';
import { Alert, Badge, Card, EmptyState } from '@/components/feitoza-ui';
import { PageContainer, PageContent, PageHeader } from '@/components/page-layout';
import { requirePageUser } from '@/features/auth/server/auth';
import { selectAccessibleProfile } from '@/features/auth/policy';
import { loadCandidateProfiles } from '@/features/profiles/server/load-profiles';
import { getPersistedJobById } from '@/features/jobs/server/persisted-jobs';
import { isJobVisibleToProfile } from '@/features/jobs/server/job-mapper';
import { getTargetCompanyById } from '@/features/companies/server/target-companies';
import { getStatus } from '@/features/job-actions/server/job-statuses';
import { JobStatusControls } from '@/features/job-actions/components/job-status-controls';
import { evaluateJob } from '@/features/job-evaluation/evaluate';
import { getLatestResearchDossier } from '@/features/opportunity-intelligence/server/dossiers';
import { OpportunityResearchPanel } from '@/features/opportunity-intelligence/components/opportunity-research-panel';
import {
  isCurrentOpportunityResearchDossier,
  opportunityResearchFingerprint,
} from '@/features/opportunity-intelligence/server/research/cache';
import { OpportunityAnalysis } from '@/features/ai-job-analysis/components/opportunity-analysis';
import { getAiAnalysisStaleness } from '@/features/ai-job-analysis/fingerprint';
import { getLatestAiAnalysis } from '@/features/ai-job-analysis/server/job-ai-analyses';
import { isPostOnlyJob, postReferenceUrl } from '@/features/manual-jobs/linkedin';
import { loadSection } from '@/lib/diagnostics';
import { resolveGeminiModel } from '@/features/ai-job-analysis/analyze-job';
import { isNewOpportunity } from '@/features/opportunity-inbox/inbox';
import { jobDecisionLabels } from '@/features/job-actions/status-presentation';
import {
  ApplicationKitPanel,
  type KitListItem,
} from '@/features/application-kit/components/application-kit-panel';
import { kitSteps } from '@/features/application-kit/insights';
import { inboxQuery, readInboxFilters } from '@/features/opportunity-inbox/filters';
import { formatDate } from '@/lib/format';
import { resumeFingerprint } from '@/features/application-kit/resume-structure';
import { listApplicationKits } from '@/features/application-kit/server/kits';
import { getResume, type CandidateResume } from '@/features/resume/server/resumes';
export const dynamic = 'force-dynamic';
export default async function OpportunityPage({
  params,
  searchParams,
}: {
  params: Promise<{ jobId: string }>;
  searchParams: Promise<{ [name: string]: string | string[] | undefined }>;
}) {
  const user = await requirePageUser();
  const [{ jobId }, query, profilesResult] = await Promise.all([
    params,
    searchParams,
    loadCandidateProfiles(user),
  ]);
  const text = (name: string) => {
    const value = query[name];
    return typeof value === 'string' ? value : null;
  };
  const profile = profilesResult.profiles
    ? selectAccessibleProfile(profilesResult.profiles, text('profileId') ?? undefined)
    : null;
  if (!profile || (query.profileId && !profile))
    return (
      <PageContainer>
        <Alert variant="danger" title="Oportunidade indisponível">
          Perfil indisponível.
        </Alert>
      </PageContainer>
    );
  const found = await getPersistedJobById(jobId);
  const job = found && isJobVisibleToProfile(found, profile.id) ? found : null;
  if (!job)
    return (
      <PageContainer>
        <EmptyState
          title="Vaga não encontrada"
          description="A oportunidade pode ter sido removida."
        />
      </PageContainer>
    );
  const [company, decision, dossier, savedAnalysis] = await Promise.all([
    job.targetCompanyId ? getTargetCompanyById(job.targetCompanyId) : Promise.resolve(null),
    getStatus(profile.id, job.id),
    getLatestResearchDossier(profile.id, job.id),
    loadSection('carregar análise da oportunidade', () => getLatestAiAnalysis(profile.id, job.id)),
  ]);
  // Profile and job visibility were checked above; only then are the résumé and kits read.
  let resume: CandidateResume | null = null;
  let kits: KitListItem[] = [];
  let kitLoadError: string | null = null;
  try {
    resume = await getResume(profile.id);
    const currentFingerprint = resume ? resumeFingerprint(resume.content) : null;
    kits = (await listApplicationKits(profile.id, job.id)).map((kit) => ({
      kit,
      stale: kit.resumeFingerprint !== currentFingerprint,
    }));
  } catch {
    kitLoadError = 'Não foi possível carregar o currículo ou os kits salvos. Tente recarregar.';
  }
  const evaluation = evaluateJob(profile, job);
  const dossierIsCurrent = isCurrentOpportunityResearchDossier(
    dossier,
    opportunityResearchFingerprint(profile, job, resolveGeminiModel()),
  );
  const closed = job.isActive === false;
  const postOnly = isPostOnlyJob(job);
  const postUrl = postOnly ? null : postReferenceUrl(job.descriptionText);
  const saved = savedAnalysis.ok ? savedAnalysis.data : null;
  const staleReason = saved
    ? getAiAnalysisStaleness(saved.inputFingerprint, profile, job, evaluation)
    : null;
  const analysis = saved ? { ...saved, stale: staleReason !== null, staleReason } : null;
  const canAnalyze = evaluation.eligible && !closed;
  const warnings = evaluation.reasons
    .filter((reason) => reason.outcome === 'fail' || reason.code === 'required-partial')
    .map((reason) => reason.message);
  const positives = evaluation.reasons
    .filter((reason) => reason.outcome === 'pass')
    .map((reason) => reason.message);
  return (
    <PageContainer>
      <PageContent>
        <PageHeader
          eyebrow={job.companyName ?? company?.name ?? 'Empresa monitorada'}
          title={job.title}
          description={job.location ?? 'Localização não informada'}
          actions={
            <a
              href={job.originalUrl}
              target="_blank"
              rel="noreferrer"
              className="text-sm font-medium text-link underline"
            >
              {closed ? 'Ver registro na fonte' : postOnly ? 'Abrir publicação' : 'Abrir fonte'}
            </a>
          }
        />
        {postUrl && (
          <a
            href={postUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-block text-sm font-medium text-link underline"
          >
            Publicação de referência no LinkedIn
            <span className="sr-only"> (abre em nova aba)</span>
          </a>
        )}
        {closed && (
          <Alert className="mt-6" variant="warning" title="Encerrada na fonte">
            Esta vaga não está mais aberta na fonte, então a candidatura não está disponível. Seu
            histórico (decisão, notas, kit, análises e candidaturas) continua visível abaixo.
          </Alert>
        )}
        <div className="mt-6 flex flex-wrap gap-2">
          <Badge variant={closed ? 'neutral' : 'success'}>
            {closed ? 'Nota com os dados salvos' : 'Compatibilidade'} {evaluation.score}/100
          </Badge>
          {!closed && (
            <Badge variant={evaluation.score >= 80 ? 'success' : 'primary'}>
              {evaluation.score >= 80 ? 'Excelente' : evaluation.score >= 70 ? 'Boa' : 'Revisar'}
            </Badge>
          )}
          {!closed && isNewOpportunity(job, new Date()) && <Badge variant="info">Nova</Badge>}
          {!closed && (job.missingSuccessfulRuns ?? 0) > 0 && (
            <Badge variant="warning">Em verificação: ausente da última coleta completa</Badge>
          )}
          <Badge variant="neutral">{jobDecisionLabels[decision.status]}</Badge>
          <Badge variant={closed || postOnly ? 'warning' : 'info'}>
            {closed
              ? 'Encerrada na fonte'
              : postOnly
                ? 'Disponibilidade a confirmar'
                : 'Vaga aberta na fonte'}
          </Badge>
        </div>
        {postOnly && !closed && (
          <p className="mt-3 text-sm text-fg-muted">
            Só conhecemos a publicação no LinkedIn. Quando achar o anúncio oficial, salve em{' '}
            <Link
              className="font-medium text-link underline"
              href={`/jobs/manual?profileId=${encodeURIComponent(profile.id)}`}
            >
              Adicionar vaga
            </Link>{' '}
            com os dois links.
          </p>
        )}
        <nav aria-label="Seções desta vaga" className="mt-4">
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium">
            {[
              ['#analysis', 'Análise'],
              ['#research', 'Pesquisa e entrevista'],
              ['#application-kit', 'Currículo para esta vaga'],
            ].map(([href, label]) => (
              <li key={href}>
                <a className="text-link underline underline-offset-4" href={href}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <Card className="mt-6 p-5">
          <p className="text-sm">Descoberta em {formatDate(job.firstSeenAt)}</p>
          {closed ? (
            <p className="mt-3 text-sm">
              Decisão registrada: <strong>{jobDecisionLabels[decision.status]}</strong>. As ações de
              candidatura ficam indisponíveis porque a vaga foi encerrada.
            </p>
          ) : (
            <JobStatusControls
              profileId={profile.id}
              jobId={job.id}
              currentStatus={decision.status}
            />
          )}
        </Card>
        <section id="analysis" className="mt-8 scroll-mt-20" aria-labelledby="analysis-heading">
          <h2 id="analysis-heading" className="text-2xl font-semibold">
            Análise da vaga
          </h2>
          {analysis || canAnalyze || !savedAnalysis.ok ? (
            <OpportunityAnalysis
              profileId={profile.id}
              jobId={job.id}
              latestAnalysis={analysis}
              unavailable={!savedAnalysis.ok}
              canAnalyze={canAnalyze}
            />
          ) : (
            <p className="mt-2 text-sm text-fg-muted">
              {closed
                ? 'Nenhuma análise foi salva antes de a vaga ser encerrada.'
                : 'A análise com Gemini fica disponível só para vagas compatíveis com o perfil.'}
            </p>
          )}
        </section>
        <section className="mt-8" aria-labelledby="fit-heading">
          <h2 id="fit-heading" className="text-2xl font-semibold">
            {closed ? 'Avaliação com os dados salvos' : 'Por que combina com seu perfil'}
          </h2>
          <p className="mt-1 text-sm text-fg-muted">
            {closed
              ? 'Calculada com os dados salvos; a vaga não está mais aberta na fonte.'
              : 'Análise atual para os dados salvos desta vaga.'}
          </p>
          <Card className="mt-4 p-5">
            <h3 className="font-semibold">Pontos fortes</h3>
            <ul className="mt-2 list-disc pl-5 text-sm">
              {positives.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <h3 className="mt-4 font-semibold">Pontos de atenção</h3>
            <ul className="mt-2 list-disc pl-5 text-sm">
              {warnings.length ? (
                warnings.map((item) => <li key={item}>{item}</li>)
              ) : (
                <li>Nenhum alerta determinístico.</li>
              )}
            </ul>
          </Card>
        </section>
        <div id="research" className="scroll-mt-20" />
        <OpportunityResearchPanel
          dossier={dossier}
          isCurrent={dossierIsCurrent}
          profileId={profile.id}
          jobId={job.id}
          jobClosed={closed}
        />
        <ApplicationKitPanel
          profileId={profile.id}
          jobId={job.id}
          jobTitle={job.title}
          jobUrl={job.originalUrl}
          jobClosed={job.isActive === false}
          resumeUpdatedAt={resume?.updatedAt ?? null}
          steps={kitSteps({
            analysis: saved,
            dossier,
            // A failed read is not a missing analysis; the server checks it again.
            canAnalyze: evaluation.eligible && savedAnalysis.ok,
          })}
          kits={kits}
          loadError={kitLoadError}
        />
        <Link
          className="mt-8 inline-block text-sm text-link underline"
          href={`/inbox?${inboxQuery(profile.id, readInboxFilters({ get: text }))}`}
        >
          Voltar para a Caixa
        </Link>
      </PageContent>
    </PageContainer>
  );
}
