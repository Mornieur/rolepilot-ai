'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition, type ReactNode } from 'react';
import Link from 'next/link';
import { Card, Select, Surface } from '@feitoza-ui/core';

import { textLink } from '@/components/button-styles';
import { PageContainer, PageContent, PageHeader, SectionHeader } from '@/components/page-layout';
import { SkeletonBlocks } from '@/components/page-skeleton';
import { SectionFailureNotice } from '@/components/section-failure';
import type { HomeCollection, HomeProfileSummary } from '@/features/home/server/load-home';
import type { Section } from '@/lib/diagnostics';
import { formatDateTime } from '@/lib/format';
import type { CandidateProfile } from '@/types/domain';

export type DashboardProps = {
  profiles: CandidateProfile[];
  /**
   * Independent sections by profile id. Only the selected profile is loaded server-side (an
   * admin can see many profiles); choosing another one navigates to `/?profileId=`.
   */
  summaries: Record<string, Section<HomeProfileSummary>>;
  /** Profile from `?profileId=`, as on the Caixa and Avaliar vagas; defaults to the first. */
  selectedProfileId?: string;
  companies: Section<{ total: number; enabled: number }>;
  lastCollection: Section<HomeCollection>;
};

const linkClass = `text-sm ${textLink}`;

const collectionStatusLabels: Record<string, string> = {
  success: 'sucesso',
  partial: 'parcial',
  failed: 'com falha',
  running: 'em andamento',
};

function Metric({
  label,
  value,
  description,
  href,
  tone = 'text-fg',
}: {
  label: string;
  value: number;
  description?: string;
  href?: string;
  tone?: string;
}) {
  const body = (
    <Card
      className={`h-full p-4 sm:p-5 ${href ? 'transition-colors duration-150 group-hover:border-primary' : ''}`}
    >
      <p className="flex items-start justify-between gap-2 text-sm text-fg-muted">
        {label}
        {href && (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="mt-0.5 h-4 w-4 shrink-0 text-link"
          >
            <path d="m9 6 6 6-6 6" />
          </svg>
        )}
      </p>
      <p className={`mt-2 text-3xl font-semibold ${tone}`}>{value}</p>
      {description && <p className="mt-1 text-xs text-fg-subtle">{description}</p>}
    </Card>
  );
  return href ? (
    <Link
      href={href}
      className="group block rounded-lg transition-shadow duration-150 focus-ring hover:shadow-md active:shadow-none"
    >
      {body}
    </Link>
  ) : (
    body
  );
}

function lastCollectionText(section: Section<HomeCollection>): string | undefined {
  if (!section.ok) return undefined;
  const last = section.data?.lastFinished;
  if (!last) return 'Nenhuma coleta concluída ainda';
  const trigger = last.trigger === 'scheduled' ? 'agendada' : 'manual';
  const status = collectionStatusLabels[last.status] ?? last.status;
  return `Última coleta concluída: ${formatDateTime(last.finishedAt)} (${trigger}, ${status})`;
}

export function Dashboard({
  profiles,
  summaries,
  companies,
  lastCollection,
  selectedProfileId: initialProfileId,
}: DashboardProps) {
  const router = useRouter();
  const [switching, startSwitch] = useTransition();
  const [selectedProfileId, setSelectedProfileId] = useState(
    initialProfileId ?? profiles[0]?.id ?? '',
  );
  const selectedProfile =
    profiles.find((profile) => profile.id === selectedProfileId) ?? profiles[0];
  if (!selectedProfile) return <EmptyDashboard />;
  const summary = summaries[selectedProfile.id];
  const profileQuery = `?profileId=${encodeURIComponent(selectedProfile.id)}`;
  const inboxHref = `/inbox${profileQuery}`;
  const evaluateHref = `/jobs/evaluate${profileQuery}`;

  return (
    <PageContainer>
      <PageContent>
        <PageHeader
          eyebrow="RolePilot AI"
          title="Inteligência de vagas para decisões focadas."
          description="Veja as oportunidades sob medida para você e o raciocínio por trás de cada recomendação."
        />
        <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <p className="text-sm text-fg-muted">
            <span className="font-medium text-fg">Objetivo:</span>{' '}
            {selectedProfile.desiredRoles.join(' · ')}
          </p>
          <div className="w-full sm:w-72">
            <Select
              id="candidate-profile"
              label="Perfil de candidatura"
              value={selectedProfile.id}
              onChange={(event) => {
                const id = event.target.value;
                setSelectedProfileId(id);
                if (!summaries[id])
                  startSwitch(() => router.push(`/?profileId=${encodeURIComponent(id)}`));
              }}
              fullWidth
            >
              {profiles.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profile.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div className="py-8">
          {switching || !summary ? (
            <section aria-busy="true" aria-label="Resumo do perfil">
              <p role="status" className="text-sm font-medium text-fg-muted">
                Carregando o resumo deste perfil…
              </p>
              <div className="mt-4 grid gap-6">
                <SkeletonBlocks layout="metrics" />
                <SkeletonBlocks layout="metrics" />
              </div>
            </section>
          ) : summary.ok ? (
            <ProfileSummary
              summary={summary.data}
              inboxHref={inboxHref}
              evaluateHref={evaluateHref}
            />
          ) : (
            <SectionFailureNotice
              failure={summary.failure}
              what="o resumo das vagas deste perfil"
            />
          )}
        </div>
        <CompaniesRegion companies={companies} lastCollection={lastCollection} />
      </PageContent>
    </PageContainer>
  );
}

function CompaniesRegion({
  companies,
  lastCollection,
}: Pick<DashboardProps, 'companies' | 'lastCollection'>): ReactNode {
  return (
    <Surface className="mb-8 p-5" aria-labelledby="company-summary-heading">
      <SectionHeader
        title={<span id="company-summary-heading">Monitoramento de empresas</span>}
        description={lastCollectionText(lastCollection)}
        action={
          <Link href="/companies" className={linkClass}>
            Gerenciar empresas
          </Link>
        }
      />
      <div className="mt-4 space-y-4">
        {companies.ok ? (
          <p className="text-sm text-fg-muted">
            {companies.data.total}{' '}
            {companies.data.total === 1 ? 'empresa configurada' : 'empresas configuradas'} ·{' '}
            {companies.data.enabled} com coleta ativada
          </p>
        ) : (
          <SectionFailureNotice failure={companies.failure} what="as empresas configuradas" />
        )}
        {!lastCollection.ok && (
          <SectionFailureNotice failure={lastCollection.failure} what="a última coleta" />
        )}
      </div>
    </Surface>
  );
}

function ProfileSummary({
  summary,
  inboxHref,
  evaluateHref,
}: {
  summary: HomeProfileSummary;
  inboxHref: string;
  evaluateHref: string;
}) {
  const waiting = summary.activeAwaitingConfirmation;
  return (
    <div className="space-y-8">
      <section aria-labelledby="active-jobs-heading">
        <h2 id="active-jobs-heading" className="text-lg font-semibold">
          Vagas deste perfil
        </h2>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Metric
            label="Vagas ativas"
            value={summary.activeJobs}
            description="abertas na fonte, visíveis a este perfil"
          />
          <Metric
            label="Encerradas"
            value={summary.closedJobs}
            description="fora das contagens"
            tone="text-fg-muted"
          />
        </div>
        {waiting > 0 && (
          <p className="mt-3 text-sm text-warning-fg">
            {waiting} {waiting === 1 ? 'ativa não apareceu' : 'ativas não apareceram'} na última
            coleta completa e {waiting === 1 ? 'está' : 'estão'} em verificação
          </p>
        )}
      </section>
      <section aria-labelledby="inbox-summary-heading">
        <SectionHeader
          title={<span id="inbox-summary-heading">Caixa de oportunidades</span>}
          action={
            <Link href={inboxHref} className={linkClass}>
              Abrir Caixa
            </Link>
          }
        />
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric label="Compatíveis e ativas" value={summary.inbox.compatible} href={inboxHref} />
          <Metric
            label="Novas nas últimas 24 h"
            value={summary.inbox.new}
            href={inboxHref}
            tone="text-link"
          />
          <Metric
            label="Salvas entre as compatíveis"
            value={summary.inbox.saved}
            href={inboxHref}
          />
          <Metric
            label="Excelentes (nota 80+)"
            value={summary.inbox.excellent}
            href={inboxHref}
            tone="text-success-fg"
          />
        </div>
      </section>
      <section aria-labelledby="job-actions-heading">
        <SectionHeader
          title={<span id="job-actions-heading">Decisões sobre vagas</span>}
          description="suas decisões em vagas ativas"
          action={
            <Link href={evaluateHref} className={linkClass}>
              Avaliar vagas
            </Link>
          }
        />
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric
            label="Salvas (todas as ativas)"
            value={summary.decisions.saved}
            tone="text-link"
          />
          <Metric label="Candidatadas" value={summary.decisions.applied} tone="text-success-fg" />
          <Metric label="Ignoradas" value={summary.decisions.ignored} tone="text-fg-muted" />
          <Metric
            label="Não tenho interesse"
            value={summary.decisions.rejected}
            tone="text-danger-fg"
          />
        </div>
      </section>
    </div>
  );
}

function EmptyDashboard() {
  return (
    <PageContainer>
      <div className="mx-auto max-w-xl">
        <Surface className="p-6">
          <p className="text-sm font-semibold tracking-[0.18em] text-link uppercase">
            RolePilot AI
          </p>
          <h1 className="mt-3 text-2xl font-semibold">Crie seu primeiro perfil de candidatura</h1>
          <p className="mt-3 text-fg-muted">
            O painel mostrará as oportunidades assim que existir ao menos um perfil salvo.
          </p>
          <Link href="/profiles" className={`mt-5 inline-block ${linkClass}`}>
            Gerenciar perfis de candidatura
          </Link>
        </Surface>
      </div>
    </PageContainer>
  );
}
