'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Badge, Button, Card, EmptyState, Select, Surface } from '@/components/feitoza-ui';
import { primaryLink, textLink } from '@/components/button-styles';
import { isPostOnlyJob } from '@/features/manual-jobs/linkedin';
import { JobStatusControls } from '@/features/job-actions/components/job-status-controls';
import {
  defaultInboxFilters,
  inboxQuery,
  minimumScores,
  readInboxFilters,
  type InboxFilters,
} from '@/features/opportunity-inbox/filters';
import { inboxWarnings, whyMatches } from '@/features/opportunity-inbox/inbox';
import { summarizeInbox } from '@/features/opportunity-inbox/summary';
import type { InboxOpportunity, InboxSummary } from '@/features/opportunity-inbox/types';
import { formatDate } from '@/lib/format';
import type { JobUserStatus } from '@/types/domain';

const priorityLabels = { excellent: 'Excelente', good: 'Boa', review: 'Revisar' } as const;
const decisionLabels = {
  new: 'Sem decisão',
  saved: 'Salva',
  applied: 'Candidatada',
  ignored: 'Ignorada',
  rejected: 'Não tenho interesse',
} as const;
const workModelLabels = { remote: 'Remoto', hybrid: 'Híbrido', 'on-site': 'Presencial' } as const;

function relativeDate(value: string) {
  const hours = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 3_600_000));
  if (hours < 1) return 'descoberta há menos de uma hora';
  if (hours < 24) return `descoberta há ${hours}h`;
  return `descoberta em ${formatDate(value)}`;
}

function OpportunityCard({
  opportunity,
  query,
  onDecision,
}: {
  opportunity: InboxOpportunity;
  /** Profile and filters, so the opportunity page can lead back to this same list. */
  query: string;
  onDecision: (status: JobUserStatus) => void;
}) {
  const why = whyMatches(opportunity);
  const warnings = inboxWarnings(opportunity);
  const workModels = opportunity.workModelMatch.detectedModels.filter(
    (model): model is keyof typeof workModelLabels => model in workModelLabels,
  );
  return (
    <article>
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h3 className="break-words text-lg font-semibold">
              <Link
                href={`/opportunities/${encodeURIComponent(opportunity.job.id)}?${query}`}
                className="rounded-sm underline-offset-4 hover:underline focus-ring"
              >
                {opportunity.job.title}
              </Link>
            </h3>
            <p className="mt-1 text-sm text-fg-muted">
              {opportunity.companyName} · {opportunity.job.location ?? 'Localização não informada'}
              {workModels.length
                ? ` · ${workModels.map((model) => workModelLabels[model]).join(', ')}`
                : ''}
            </p>
          </div>
          <Badge variant="success">{opportunity.score}/100</Badge>
        </div>
        <div className="mt-3 flex flex-wrap gap-2" aria-label="Resumo da oportunidade">
          {opportunity.isNew && <Badge variant="info">Nova</Badge>}
          {(opportunity.job.missingSuccessfulRuns ?? 0) > 0 &&
            opportunity.job.isActive !== false && (
              <Badge variant="warning">Em verificação: ausente da última coleta completa</Badge>
            )}
          <Badge variant={opportunity.priority === 'excellent' ? 'success' : 'primary'}>
            {priorityLabels[opportunity.priority]}
          </Badge>
          {opportunity.decision !== 'new' && (
            <Badge variant="primary">{decisionLabels[opportunity.decision]}</Badge>
          )}
        </div>
        <p className="mt-3 text-sm text-fg-muted">{relativeDate(opportunity.job.firstSeenAt)}</p>
        {opportunity.matchedRequiredKeywords.length > 0 && (
          <p className="mt-3 text-sm">
            <strong>Obrigatórias:</strong> {opportunity.matchedRequiredKeywords.join(', ')}
          </p>
        )}
        {opportunity.matchedPreferredKeywords.length > 0 && (
          <p className="mt-1 text-sm">
            <strong>Desejáveis:</strong> {opportunity.matchedPreferredKeywords.join(', ')}
          </p>
        )}
        {isPostOnlyJob(opportunity.job) && (
          <p className="mt-3">
            <Badge variant="warning">Disponibilidade a confirmar</Badge>
          </p>
        )}
        {why && <p className="mt-3 text-sm text-fg-muted">{why}</p>}
        {warnings.length > 0 && (
          <section
            className="mt-3 border-l-4 border-warning-line pl-3"
            aria-label="Atenção antes de decidir"
          >
            <h4 className="text-sm font-semibold">Atenção</h4>
            <ul className="mt-1 list-disc pl-5 text-sm">
              {warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </section>
        )}
        <JobStatusControls
          profileId={opportunity.profileId}
          jobId={opportunity.job.id}
          currentStatus={opportunity.decision}
          onChange={onDecision}
          variant="compact"
          lead={
            <Link
              href={`/opportunities/${encodeURIComponent(opportunity.job.id)}?${query}`}
              className={primaryLink}
            >
              Ver vaga
            </Link>
          }
        />
        <p className="mt-2 text-sm">
          <a
            href={opportunity.job.originalUrl}
            target="_blank"
            rel="noreferrer"
            className={textLink}
          >
            {isPostOnlyJob(opportunity.job) ? 'Ver publicação original' : 'Ver anúncio original'}{' '}
            <span className="sr-only">(abre em nova aba)</span>
          </a>
        </p>
      </Card>
    </article>
  );
}

export function OpportunityInbox({
  profileId,
  opportunities: initialOpportunities,
}: {
  profileId: string;
  opportunities: InboxOpportunity[];
  /** Server counts at load; the header recounts from `opportunities` after each decision. */
  summary?: InboxSummary;
}) {
  const [opportunities, setOpportunities] = useState(initialOpportunities);
  const searchParams = useSearchParams();
  const [filters, setFilters] = useState(() => readInboxFilters(searchParams));
  const { status, minimumScore } = filters;
  // Jobs decided here stay on screen under the current filters, with their new state and the
  // control that undoes it, until the person changes a filter.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  // Switching profiles in the selector keeps this component mounted: start over from the new
  // profile's opportunities and filters instead of showing the previous profile's list.
  const [shownProfileId, setShownProfileId] = useState(profileId);
  if (shownProfileId !== profileId) {
    setShownProfileId(profileId);
    setOpportunities(initialOpportunities);
    setFilters(defaultInboxFilters);
    setKept(new Set());
  }
  const summary = useMemo(() => summarizeInbox(opportunities), [opportunities]);
  const companies = [
    ...new Set(opportunities.map((opportunity) => opportunity.companyName)),
  ].sort();
  // A company from an old address that has no opportunity now must not hide everything.
  const company = companies.includes(filters.company) ? filters.company : 'all';
  const query = inboxQuery(profileId, { status, minimumScore, company });
  function changeFilters(change: Partial<InboxFilters>) {
    const next = { status, minimumScore, company, ...change };
    setKept(new Set());
    setFilters(next);
    window.history.replaceState(null, '', `?${inboxQuery(profileId, next)}`);
  }
  const visible = useMemo(
    () =>
      opportunities.filter(
        (opportunity) =>
          kept.has(opportunity.job.id) ||
          ((status === 'actionable'
            ? ['new', 'saved'].includes(opportunity.decision)
            : status === 'all' || opportunity.decision === status) &&
            opportunity.score >= minimumScore &&
            (company === 'all' || opportunity.companyName === company)),
      ),
    [company, kept, minimumScore, opportunities, status],
  );
  function decisionChanged(jobId: string, decision: JobUserStatus) {
    setKept((current) => new Set(current).add(jobId));
    setOpportunities((current) =>
      current.map((opportunity) =>
        opportunity.job.id === jobId ? { ...opportunity, decision } : opportunity,
      ),
    );
  }
  const activeFilters = [status !== 'actionable', minimumScore > 0, company !== 'all'].filter(
    Boolean,
  ).length;
  const narrowed = minimumScore > 0 || company !== 'all';
  const empty = narrowed
    ? 'Nenhuma oportunidade com estes filtros.'
    : status === 'saved'
      ? 'Você ainda não salvou oportunidades.'
      : status === 'new'
        ? 'Nenhuma oportunidade sem decisão no momento.'
        : status === 'actionable'
          ? 'Nenhuma oportunidade sem decisão ou salva no momento.'
          : 'Nenhuma oportunidade compatível no momento.';
  return (
    <section className="mt-6" aria-labelledby="inbox-heading">
      <div
        role="group"
        className="flex flex-wrap gap-x-4 gap-y-1 sm:grid sm:grid-cols-2 sm:gap-3 xl:grid-cols-4"
        aria-label="Resumo diário"
      >
        {[
          [summary.compatible, 'oportunidades compatíveis'],
          [summary.new, 'novas nas últimas 24 h'],
          [summary.saved, 'salvas entre as compatíveis'],
          [summary.excellent, 'excelentes (nota 80+)'],
        ].map(([count, label]) => (
          // One line of text on a phone, so the first job is not pushed down; cards from sm up.
          <p
            key={String(label)}
            className="flex items-baseline gap-1 text-sm text-fg-muted sm:block sm:rounded-md sm:border sm:border-line sm:bg-surface sm:p-4"
          >
            <strong className="text-fg sm:block sm:text-2xl">{count}</strong>
            {label}
          </p>
        ))}
      </div>
      <Button
        type="button"
        variant="secondary"
        className="mt-4 w-full sm:hidden!"
        aria-expanded={filtersOpen}
        aria-controls="inbox-filters"
        onClick={() => setFiltersOpen(!filtersOpen)}
      >
        Filtros
        {activeFilters ? ` (${activeFilters} ${activeFilters === 1 ? 'ativo' : 'ativos'})` : ''}
      </Button>
      <Surface
        id="inbox-filters"
        className={`mt-3 p-4 sm:mt-6 ${filtersOpen ? '' : 'max-sm:hidden!'}`}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Select
            label="Status"
            value={status}
            onChange={(event) => changeFilters({ status: event.target.value })}
            fullWidth
          >
            <option value="actionable">Sem decisão e salvas</option>
            <option value="new">Sem decisão</option>
            <option value="saved">Salvas</option>
            <option value="applied">Candidatada</option>
            <option value="ignored">Ignoradas</option>
            <option value="rejected">Não tenho interesse</option>
            <option value="all">Todas compatíveis</option>
          </Select>
          <Select
            label="Nota mínima"
            value={String(minimumScore)}
            onChange={(event) => changeFilters({ minimumScore: Number(event.target.value) })}
            fullWidth
          >
            <option value="0">Todas</option>
            {minimumScores.map((score) => (
              <option key={score} value={score}>
                {score} ou mais
              </option>
            ))}
          </Select>
          <Select
            label="Empresa"
            value={company}
            onChange={(event) => changeFilters({ company: event.target.value })}
            fullWidth
          >
            <option value="all">Todas</option>
            {companies.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </Select>
        </div>
      </Surface>
      <h2 id="inbox-heading" className="mt-8 text-xl font-semibold">
        Oportunidades para revisar
      </h2>
      <p className="mt-1 text-sm text-fg-muted">
        Ordenadas por prioridade e, dentro de cada grupo, por descoberta mais recente. Para desfazer
        uma decisão, toque nela de novo.
      </p>
      {visible.length ? (
        <div className="mt-4 space-y-4">
          {visible.map((opportunity) => (
            <OpportunityCard
              key={opportunity.job.id}
              opportunity={opportunity}
              query={query}
              onDecision={(decision) => decisionChanged(opportunity.job.id, decision)}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          className="mt-4"
          title={empty}
          action={
            narrowed ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => changeFilters({ minimumScore: 0, company: 'all' })}
              >
                Limpar filtros
              </Button>
            ) : undefined
          }
        />
      )}
      <input type="hidden" value={profileId} readOnly aria-hidden="true" />
    </section>
  );
}
