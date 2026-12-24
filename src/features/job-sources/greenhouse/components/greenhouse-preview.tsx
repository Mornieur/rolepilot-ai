'use client';

import Link from 'next/link';
import { useActionState } from 'react';

import {
  previewGreenhouseJobsAction,
  saveGreenhouseJobsAction,
} from '@/features/job-sources/greenhouse/actions';
import {
  initialGreenhouseCollectionState,
  initialGreenhousePreviewState,
  type GreenhousePreviewActionState,
} from '@/features/job-sources/greenhouse/action-state';
import { shortenPreview } from '@/features/job-sources/greenhouse/description';
import type { ExternalJobPreview } from '@/features/job-sources/greenhouse/types';
import type { TargetCompany } from '@/types/domain';
import { isCollectableProvider, providerLabels } from '@/features/job-sources/provider-labels';
import { Button, Card, Surface } from '@/components/feitoza-ui';
import { PageContainer, PageContent } from '@/components/page-layout';
import { formatDateTime } from '@/lib/format';
import { PendingLabel } from '@/components/pending-label';

export function GreenhousePreview({ company }: { company: TargetCompany }) {
  const [state, formAction, pending] = useActionState(
    previewGreenhouseJobsAction,
    initialGreenhousePreviewState,
  );
  const [collection, collectionAction, saving] = useActionState(
    saveGreenhouseJobsAction,
    initialGreenhouseCollectionState,
  );
  const sourceLabel = providerLabels[company.provider];
  const unavailableReason = !isCollectableProvider(company.provider)
    ? `A prévia para ${sourceLabel} está planejada, mas ainda não está disponível.`
    : !company.enabled
      ? 'Marque a empresa para monitoramento futuro antes de solicitar uma prévia manual.'
      : null;
  return (
    <PageContainer>
      <PageContent>
        <Surface className="p-5 sm:p-6">
          <Link
            href="/companies"
            className="text-sm rounded-sm font-medium text-link underline underline-offset-4 transition-colors duration-150 hover:text-primary-hover focus-ring"
          >
            Voltar às empresas
          </Link>
          <header className="mt-6 border-b border-line pb-6">
            <p className="text-sm font-semibold tracking-[0.18em] text-link uppercase">
              RolePilot AI
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight">
              Prévia de vagas {sourceLabel}
            </h1>
            <p className="mt-2 text-fg-muted">
              {company.name} · {company.boardIdentifier}
            </p>
            <p className="mt-4 rounded-md border border-primary-line bg-primary-subtle p-3 text-sm text-fg">
              Apenas prévia — estas vagas ainda não foram salvas no RolePilot.
            </p>
          </header>
          <section className="mt-8" aria-labelledby="preview-request">
            <h2 id="preview-request" className="text-xl font-semibold">
              Coleta manual
            </h2>
            <p className="mt-2 text-sm text-fg-muted">
              Solicite vagas publicadas atualmente pela API pública oficial do {sourceLabel}.
            </p>
            <form action={formAction} className="mt-4">
              <input type="hidden" name="companyId" value={company.id} />
              <Button type="submit" disabled={pending || Boolean(unavailableReason)}>
                <PendingLabel pending={pending} pendingText="Solicitando prévia…">
                  Ver vagas
                </PendingLabel>
              </Button>
            </form>
            {unavailableReason && (
              <p className="mt-3 text-sm text-warning-fg">{unavailableReason}</p>
            )}
            <PreviewStatus state={state} loading={pending} sourceLabel={sourceLabel} />
          </section>
          {state.status === 'success' && state.jobs && (
            <>
              <JobList
                jobs={state.jobs}
                total={state.total ?? state.jobs.length}
                skippedJobs={state.skippedJobs ?? 0}
                requestedAt={state.requestedAt}
              />
              <form action={collectionAction} className="mt-6">
                <input type="hidden" name="companyId" value={company.id} />
                <p className="mb-2 text-sm text-fg-muted">
                  Salvar consulta o {sourceLabel} novamente no servidor; os dados da prévia não são
                  enviados pelo navegador.
                </p>
                <Button type="submit" disabled={saving}>
                  <PendingLabel pending={saving} pendingText="Salvando vagas coletadas…">
                    Salvar vagas coletadas
                  </PendingLabel>
                </Button>
              </form>
              {collection.status === 'error' && (
                <p role="alert" className="mt-3 text-sm text-danger-fg">
                  {collection.message}
                </p>
              )}
              {collection.status === 'success' && collection.result && (
                <p role="status" className="mt-3 text-sm text-success-fg">
                  Salvas: {collection.result.created} criadas, {collection.result.updated}{' '}
                  atualizadas, {collection.result.unchanged} sem alteração,{' '}
                  {collection.result.skipped} ignoradas, {collection.result.malformed} inválidas.
                </p>
              )}
            </>
          )}
        </Surface>
      </PageContent>
    </PageContainer>
  );
}

function PreviewStatus({
  state,
  loading,
  sourceLabel,
}: {
  state: GreenhousePreviewActionState;
  loading: boolean;
  sourceLabel: string;
}) {
  if (loading)
    return (
      <p role="status" className="mt-3 text-sm text-fg-muted">
        Solicitando vagas publicadas no {sourceLabel}…
      </p>
    );
  if (state.status === 'idle')
    return (
      <p role="status" className="mt-3 text-sm text-fg-muted">
        Nenhuma prévia foi solicitada ainda.
      </p>
    );
  if (state.status === 'success')
    return (
      <p role="status" className="mt-3 text-sm text-success-fg">
        Prévia recebida com sucesso.
      </p>
    );
  if (state.status === 'empty')
    return (
      <p role="status" className="mt-3 text-sm text-fg-muted">
        {state.message}
      </p>
    );
  return (
    <p role="alert" className="mt-3 text-sm text-danger-fg">
      {state.message}
    </p>
  );
}

function JobList({
  jobs,
  total,
  skippedJobs,
  requestedAt,
}: {
  jobs: ExternalJobPreview[];
  total: number;
  skippedJobs: number;
  requestedAt?: string;
}) {
  return (
    <section className="mt-10" aria-labelledby="preview-results">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="preview-results" className="text-xl font-semibold">
          Vagas publicadas
        </h2>
        <p className="text-sm text-fg-muted">
          {total} retornadas
          {skippedJobs > 0 ? ` · ${skippedJobs} entradas inválidas excluídas` : ''}
        </p>
      </div>
      {requestedAt && (
        <p className="mt-2 text-sm text-fg-muted">Solicitada em {formatDateTime(requestedAt)}</p>
      )}
      <div className="mt-4 space-y-4">
        {jobs.map((job) => (
          <article key={job.externalId}>
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold">{job.title}</h3>
                  <p className="mt-1 text-sm text-fg-muted">
                    {[job.location, job.language].filter(Boolean).join(' · ') ||
                      'Localização não informada'}
                  </p>
                </div>
                <a
                  href={job.originalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm rounded-sm font-medium text-link underline underline-offset-4 transition-colors duration-150 hover:text-primary-hover focus-ring"
                >
                  Abrir vaga original
                </a>
              </div>
              {job.descriptionText && (
                <p className="mt-4 whitespace-pre-line text-sm leading-6 text-fg-muted">
                  {shortenPreview(job.descriptionText)}
                </p>
              )}
              <Metadata label="Departamentos" values={job.departments} />
              <Metadata label="Escritórios" values={job.offices} />
              {job.sourceUpdatedAt && (
                <p className="mt-3 text-xs text-fg-muted">
                  Atualizada na fonte: {formatDateTime(job.sourceUpdatedAt)}
                </p>
              )}
            </Card>
          </article>
        ))}
      </div>
    </section>
  );
}
function Metadata({ label, values }: { label: string; values: string[] }) {
  return values.length ? (
    <p className="mt-3 text-sm text-fg-muted">
      <span className="font-medium text-fg">{label}:</span> {values.join(', ')}
    </p>
  ) : null;
}
