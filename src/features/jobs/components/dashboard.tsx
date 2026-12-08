'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Card, Select, Surface } from '@feitoza-ui/core';

import {
  MetricCard,
  PageContainer,
  PageContent,
  PageHeader,
  SectionHeader,
} from '@/components/page-layout';
import { getMockAnalysis } from '@/features/jobs/mock-data';
import { formatLabel, formatScore } from '@/lib/format';
import type {
  CandidateProfile,
  Job,
  JobAnalysis,
  JobUserStatus,
  Recommendation,
  TargetCompany,
} from '@/types/domain';

type DashboardProps = {
  profiles: CandidateProfile[];
  jobs: Job[];
  analyses: JobAnalysis[];
  companies?: TargetCompany[];
  companyError?: string | null;
  persistedJobCount?: number;
  jobStatusCountsByProfile?: Record<string, Record<JobUserStatus, number>>;
  jobStatusCountsError?: string | null;
};

const recommendationStyles: Record<Recommendation, string> = {
  recommended: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  consider: 'bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100',
  skipped: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-100',
};
const linkClass =
  'text-sm font-medium text-sky-700 underline underline-offset-4 focus:outline-none focus:ring-2 focus:ring-sky-400 dark:text-cyan-300';

export function Dashboard({
  profiles,
  jobs,
  analyses,
  companies = [],
  companyError = null,
  persistedJobCount = 0,
  jobStatusCountsByProfile = {},
  jobStatusCountsError = null,
}: DashboardProps) {
  const [selectedProfileId, setSelectedProfileId] = useState(profiles[0]?.id ?? '');
  const selectedProfile =
    profiles.find((profile) => profile.id === selectedProfileId) ?? profiles[0];
  const matchedJobs = useMemo(
    () =>
      !selectedProfile
        ? []
        : jobs
            .flatMap((job) => {
              const analysis = getMockAnalysis(selectedProfile.id, job.id, analyses);
              return analysis ? [{ job, analysis }] : [];
            })
            .sort((left, right) => right.analysis.score - left.analysis.score),
    [analyses, jobs, selectedProfile],
  );

  if (!selectedProfile) return <EmptyDashboard />;
  const recommendationCount = (recommendation: Recommendation) =>
    matchedJobs.filter((item) => item.analysis.recommendation === recommendation).length;
  const statusCounts = jobStatusCountsByProfile[selectedProfile.id] ?? {
    new: 0,
    saved: 0,
    ignored: 0,
    applied: 0,
    rejected: 0,
  };

  return (
    <PageContainer>
      <PageContent>
        <PageHeader
          eyebrow="RolePilot AI"
          title="Inteligência de vagas para decisões focadas."
          description="Veja as oportunidades sob medida para você e o raciocínio por trás de cada recomendação."
          actions={
            <div className="flex flex-wrap gap-4">
              <Link href="/insights" className={linkClass}>
                Visão geral
              </Link>
              <Link href="/profiles" className={linkClass}>
                Gerenciar perfis
              </Link>
            </div>
          }
        />
        <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            <span className="font-medium text-slate-800 dark:text-slate-100">Objetivo:</span>{' '}
            {selectedProfile.desiredRoles.join(' · ')}
          </p>
          <div className="w-full sm:w-72">
            <Select
              id="candidate-profile"
              label="Perfil de candidatura"
              value={selectedProfile.id}
              onChange={(event) => setSelectedProfileId(event.target.value)}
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
        <section
          className="grid gap-3 py-8 sm:grid-cols-2 lg:grid-cols-4"
          aria-label="Resumo das oportunidades"
        >
          <MetricCard label="Total de oportunidades" value={matchedJobs.length} />
          <MetricCard
            label="Recomendadas"
            value={recommendationCount('recommended')}
            tone="text-emerald-800 dark:text-emerald-300"
          />
          <MetricCard
            label="Vale considerar"
            value={recommendationCount('consider')}
            tone="text-amber-800 dark:text-amber-300"
          />
          <MetricCard
            label="Descartadas"
            value={recommendationCount('skipped')}
            tone="text-slate-600 dark:text-slate-300"
          />
        </section>
        <Surface className="mb-8 p-5">
          <SectionHeader
            title="Vagas coletadas"
            description={`${persistedJobCount} ${persistedJobCount === 1 ? 'vaga armazenada' : 'vagas armazenadas'} das fontes. Nenhuma análise de IA foi feita.`}
            action={
              <Link href="/jobs" className={linkClass}>
                Ver vagas
              </Link>
            }
          />
        </Surface>
        <Surface className="mb-8 p-5" aria-labelledby="job-actions-heading">
          <h2 id="job-actions-heading" className="text-lg font-semibold">
            Decisões sobre vagas
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Decisões explícitas para {selectedProfile.name}.
          </p>
          {jobStatusCountsError ? (
            <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">
              Contadores de decisões indisponíveis: {jobStatusCountsError}
            </p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard
                label="Salvas"
                value={statusCounts.saved}
                tone="text-sky-800 dark:text-cyan-300"
              />
              <MetricCard
                label="Candidatadas"
                value={statusCounts.applied}
                tone="text-emerald-800 dark:text-emerald-300"
              />
              <MetricCard
                label="Ignoradas"
                value={statusCounts.ignored}
                tone="text-slate-600 dark:text-slate-300"
              />
              <MetricCard
                label="Não tenho interesse"
                value={statusCounts.rejected}
                tone="text-red-800 dark:text-red-300"
              />
            </div>
          )}
        </Surface>
        <Surface className="mb-8 p-5">
          <SectionHeader
            title="Filtragem determinística"
            description="Avalie as vagas coletadas com as preferências do perfil em regras explícitas, sem IA."
          />
          <Link href="/jobs/evaluate" className={`mt-3 inline-block ${linkClass}`}>
            Avaliar vagas coletadas
          </Link>
        </Surface>
        <Surface className="mb-8 p-5" aria-labelledby="company-summary-heading">
          <SectionHeader
            title={<span id="company-summary-heading">Monitoramento de empresas</span>}
            description="Apenas configuração: a coleta de vagas ainda não está ativa."
            action={
              <Link href="/companies" className={linkClass}>
                Gerenciar empresas
              </Link>
            }
          />
          {companyError ? (
            <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">
              Configuração de empresas indisponível: {companyError}
            </p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <MetricCard label="Empresas monitoradas" value={companies.length} />
              <MetricCard
                label="Monitoramento ativo"
                value={companies.filter((company) => company.enabled).length}
                tone="text-emerald-800 dark:text-emerald-300"
              />
              <MetricCard
                label="Prioridade alta"
                value={companies.filter((company) => company.priority === 'high').length}
                tone="text-amber-800 dark:text-amber-300"
              />
            </div>
          )}
        </Surface>
        <section aria-labelledby="opportunities-heading">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-4">
            <h2 id="opportunities-heading" className="text-xl font-semibold">
              Oportunidades
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Análises de vagas de exemplo
            </p>
          </div>
          <div className="space-y-4">
            {matchedJobs.map(({ job, analysis }) => (
              <JobCard key={job.id} job={job} analysis={analysis} />
            ))}
          </div>
        </section>
      </PageContent>
    </PageContainer>
  );
}

function EmptyDashboard() {
  return (
    <PageContainer>
      <div className="mx-auto max-w-xl">
        <Surface className="p-6">
          <p className="text-sm font-semibold tracking-[0.18em] text-sky-700 uppercase dark:text-cyan-300">
            RolePilot AI
          </p>
          <h1 className="mt-3 text-2xl font-semibold">Crie seu primeiro perfil de candidatura</h1>
          <p className="mt-3 text-slate-600 dark:text-slate-300">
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

function JobCard({ job, analysis }: { job: Job; analysis: JobAnalysis }) {
  return (
    <article>
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{job.company}</p>
            <h3 className="mt-1 break-words text-xl font-semibold">{job.title}</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {job.location} · {formatLabel(job.workModel)} · {formatLabel(job.seniority)}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end">
            <span
              className="text-2xl font-semibold"
              aria-label={`Compatibilidade: ${formatScore(analysis.score)}`}
            >
              {formatScore(analysis.score)}
            </span>
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${recommendationStyles[analysis.recommendation]}`}
            >
              {formatLabel(analysis.recommendation)}
            </span>
          </div>
        </div>
        <p className="mt-4 break-words text-sm leading-6 text-slate-600 dark:text-slate-300">
          {analysis.summary}
        </p>
        <div className="mt-5 grid gap-5 border-t border-slate-200 pt-5 dark:border-slate-700 md:grid-cols-2">
          <InsightList title="Pontos fortes" items={analysis.strengths} />
          <InsightList
            title="Principais lacunas"
            items={[...analysis.gaps, ...analysis.blockingReasons]}
            muted
          />
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-sm dark:border-slate-700">
          <span className="text-slate-500 dark:text-slate-400">Fonte: {job.source}</span>
          {job.originalUrl ? (
            <a className={linkClass} href={job.originalUrl} target="_blank" rel="noreferrer">
              Ver fonte original <span className="sr-only">(abre em nova aba)</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              aria-disabled="true"
              title="Os links das fontes não estão conectados neste exemplo"
              className="cursor-not-allowed font-medium text-slate-400"
            >
              Fonte original indisponível
            </button>
          )}
        </div>
      </Card>
    </article>
  );
}

function InsightList({
  title,
  items,
  muted = false,
}: {
  title: string;
  items: string[];
  muted?: boolean;
}) {
  return (
    <div>
      <h4 className="text-sm font-semibold">{title}</h4>
      <ul
        className={`mt-2 space-y-1 text-sm ${muted ? 'text-slate-600 dark:text-slate-300' : 'text-slate-700 dark:text-slate-200'}`}
      >
        {items.map((item) => (
          <li key={item} className="flex gap-2">
            <span aria-hidden="true">—</span>
            <span className="break-words">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
