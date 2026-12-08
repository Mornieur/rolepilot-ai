'use client';

import { startTransition, useMemo, useRef, useState } from 'react';
import { Badge, Button, Card, EmptyState, Select, Surface } from '@/components/feitoza-ui';
import { ExternalTextLink, TextLink } from '@/components/text-link';
import { saveJobStatusAction } from '@/features/job-actions/actions';
import { initialJobStatusActionState } from '@/features/job-actions/action-state';
import { inboxWarnings, whyMatches } from '@/features/opportunity-inbox/inbox';
import type {
  InboxOpportunity,
  InboxSummary,
  OpportunityPriority,
} from '@/features/opportunity-inbox/types';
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

type StatusFilter = 'actionable' | 'all' | JobUserStatus;
const defaultFilters = { status: 'actionable' as StatusFilter, priority: 'all', company: 'all' };

/** Empty message when only the status filter is narrowing the list. */
const statusEmptyTitles: Record<StatusFilter, string> = {
  actionable: 'Nenhuma oportunidade sem decisão ou salva no momento.',
  new: 'Nenhuma oportunidade sem decisão no momento.',
  saved: 'Você ainda não salvou oportunidades.',
  applied: 'Nenhuma oportunidade marcada como Candidatei.',
  ignored: 'Nenhuma oportunidade ignorada.',
  rejected: 'Nenhuma oportunidade rejeitada.',
  all: 'Nenhuma oportunidade compatível no momento.',
};

function relativeDate(value: string) {
  const hours = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 3_600_000));
  if (hours < 1) return 'descoberta há menos de uma hora';
  if (hours < 24) return `descoberta há ${hours}h`;
  return `descoberta em ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium' }).format(new Date(value))}`;
}

function countLabel(count: number) {
  return count === 1 ? '1 oportunidade compatível' : `${count} oportunidades compatíveis`;
}

function OpportunityActions({
  opportunity,
  onDecision,
}: {
  opportunity: InboxOpportunity;
  onDecision: (status: JobUserStatus) => void;
}) {
  const [pending, setPending] = useState<JobUserStatus | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );
  const actions: { status: Exclude<JobUserStatus, 'new'>; label: string }[] = [
    { status: 'saved', label: 'Salvar' },
    { status: 'applied', label: 'Candidatada' },
    { status: 'ignored', label: 'Ignorar' },
    { status: 'rejected', label: 'Não tenho interesse' },
  ];
  function submit(status: Exclude<JobUserStatus, 'new'>) {
    setPending(status);
    setFeedback(null);
    const formData = new FormData();
    formData.set('profileId', opportunity.profileId);
    formData.set('jobId', opportunity.job.id);
    formData.set('status', status);
    startTransition(async () => {
      const result = await saveJobStatusAction(initialJobStatusActionState, formData);
      setPending(null);
      setFeedback(
        result.status === 'error'
          ? { tone: 'error', text: result.message ?? 'Não foi possível salvar. Tente novamente.' }
          : result.message
            ? { tone: 'success', text: result.message }
            : null,
      );
      if (
        result.status === 'success' &&
        result.current &&
        ['new', 'saved', 'ignored', 'applied', 'rejected'].includes(result.current)
      )
        onDecision(result.current as JobUserStatus);
    });
  }
  return (
    <div className="mt-4">
      <div className="flex flex-wrap gap-2" aria-label={`Ações para ${opportunity.job.title}`}>
        {actions.map((action) => (
          <Button
            key={action.status}
            type="button"
            variant={opportunity.decision === action.status ? 'primary' : 'secondary'}
            disabled={pending !== null}
            aria-pressed={opportunity.decision === action.status}
            onClick={() => submit(action.status)}
          >
            {pending === action.status ? 'Salvando…' : action.label}
          </Button>
        ))}
      </div>
      {feedback?.tone === 'success' && (
        <p className="mt-2 text-sm" role="status">
          {feedback.text}
        </p>
      )}
      {feedback?.tone === 'error' && (
        <p className="mt-2 text-sm font-medium text-(--fz-feedback-danger)" role="alert">
          {feedback.text}
        </p>
      )}
      {opportunity.decision === 'applied' && (
        <p className="mt-2 text-sm">
          <TextLink href={`/applications?profileId=${encodeURIComponent(opportunity.profileId)}`}>
            Ver em Candidaturas
          </TextLink>
        </p>
      )}
    </div>
  );
}

function OpportunityCard({
  opportunity,
  onDecision,
}: {
  opportunity: InboxOpportunity;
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
            <h3 className="break-words text-lg font-semibold">{opportunity.job.title}</h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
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
          <Badge variant={opportunity.priority === 'excellent' ? 'success' : 'primary'}>
            {priorityLabels[opportunity.priority]}
          </Badge>
          <Badge variant={opportunity.decision === 'new' ? 'neutral' : 'primary'}>
            {decisionLabels[opportunity.decision]}
          </Badge>
        </div>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
          {relativeDate(opportunity.job.firstSeenAt)}
        </p>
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
        {why && <p className="mt-3 text-sm text-slate-700 dark:text-slate-200">{why}</p>}
        {warnings.length > 0 && (
          <section
            className="mt-3 border-l-4 border-amber-500 pl-3"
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
        <OpportunityActions opportunity={opportunity} onDecision={onDecision} />
        <div className="mt-4 flex flex-wrap gap-4 text-sm">
          <TextLink
            href={`/opportunities/${encodeURIComponent(opportunity.job.id)}?profileId=${encodeURIComponent(opportunity.profileId)}`}
          >
            Ver oportunidade
          </TextLink>
          <ExternalTextLink href={opportunity.job.originalUrl}>Abrir fonte</ExternalTextLink>
        </div>
      </Card>
    </article>
  );
}

export function OpportunityInbox({
  profileId,
  opportunities: initialOpportunities,
  summary,
}: {
  profileId: string;
  opportunities: InboxOpportunity[];
  summary: InboxSummary;
}) {
  const [opportunities, setOpportunities] = useState(initialOpportunities);
  const [status, setStatus] = useState<StatusFilter>(defaultFilters.status);
  const [priority, setPriority] = useState<'all' | OpportunityPriority>('all');
  const [company, setCompany] = useState(defaultFilters.company);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const companies = [
    ...new Set(opportunities.map((opportunity) => opportunity.companyName)),
  ].sort();
  const visible = useMemo(
    () =>
      opportunities.filter(
        (opportunity) =>
          (status === 'actionable'
            ? ['new', 'saved'].includes(opportunity.decision)
            : status === 'all' || opportunity.decision === status) &&
          (priority === 'all' || opportunity.priority === priority) &&
          (company === 'all' || opportunity.companyName === company),
      ),
    [company, opportunities, priority, status],
  );
  const filtersChanged =
    status !== defaultFilters.status ||
    priority !== defaultFilters.priority ||
    company !== defaultFilters.company;
  const hidden = opportunities.length - visible.length;

  function decisionChanged(jobId: string, decision: JobUserStatus) {
    setOpportunities((current) =>
      current.map((opportunity) =>
        opportunity.job.id === jobId ? { ...opportunity, decision } : opportunity,
      ),
    );
  }
  /** Back to the default view; focus moves to the list so keyboard users are not left on <body>. */
  function clearFilters() {
    setStatus(defaultFilters.status);
    setPriority('all');
    setCompany(defaultFilters.company);
    headingRef.current?.focus();
  }

  const clearButton = (
    <Button type="button" variant="secondary" onClick={clearFilters}>
      Limpar filtros
    </Button>
  );
  let emptyState;
  if (opportunities.length === 0)
    emptyState = (
      <EmptyState
        className="mt-4"
        title="Nenhuma oportunidade compatível no momento."
        description="Quando uma vaga coletada combinar com este perfil, ela aparece aqui."
        action={<TextLink href="/jobs/evaluate">Avaliar vagas</TextLink>}
      />
    );
  else if (visible.length === 0)
    emptyState = (
      <EmptyState
        className="mt-4"
        title={
          priority === 'all' && company === 'all'
            ? statusEmptyTitles[status]
            : 'Nenhuma oportunidade com estes filtros.'
        }
        description={`${countLabel(hidden)} fora destes filtros.`}
        action={filtersChanged ? clearButton : undefined}
        secondaryAction={
          filtersChanged ? undefined : (
            <Button type="button" variant="secondary" onClick={() => setStatus('all')}>
              Ver todas compatíveis
            </Button>
          )
        }
      />
    );

  return (
    <section className="mt-6" aria-labelledby="inbox-heading">
      <div
        role="group"
        className="grid grid-cols-2 gap-3 xl:grid-cols-4"
        aria-label="Resumo diário"
      >
        {[
          [summary.compatible, 'oportunidades compatíveis'],
          [summary.new, 'novas'],
          [summary.saved, 'salvas'],
          [summary.excellent, 'excelentes'],
        ].map(([count, label]) => (
          <Surface key={String(label)} className="p-4">
            <strong className="text-2xl">{count}</strong>
            <p className="text-sm text-slate-600 dark:text-slate-300">{label}</p>
          </Surface>
        ))}
      </div>
      <Surface className="mt-6 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Select
            label="Status"
            value={status}
            onChange={(event) => setStatus(event.target.value as StatusFilter)}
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
            label="Prioridade"
            value={priority}
            onChange={(event) => setPriority(event.target.value as 'all' | OpportunityPriority)}
            fullWidth
          >
            <option value="all">Todas</option>
            <option value="excellent">Excelente</option>
            <option value="good">Boa</option>
            <option value="review">Revisar</option>
          </Select>
          <Select
            label="Empresa"
            value={company}
            onChange={(event) => setCompany(event.target.value)}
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
        {filtersChanged && visible.length > 0 && <div className="mt-3">{clearButton}</div>}
      </Surface>
      <h2
        id="inbox-heading"
        ref={headingRef}
        tabIndex={-1}
        className="mt-8 rounded-sm text-xl font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--fz-action-primary)"
      >
        Oportunidades para revisar
      </h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
        Ordenadas por prioridade e, dentro de cada grupo, por descoberta mais recente.
      </p>
      <p className="mt-1 text-sm font-medium" aria-live="polite">
        {opportunities.length > 0 &&
          `Mostrando ${visible.length} de ${countLabel(opportunities.length)}.`}
      </p>
      {visible.length ? (
        <div className="mt-4 space-y-4">
          {visible.map((opportunity) => (
            <OpportunityCard
              key={opportunity.job.id}
              opportunity={opportunity}
              onDecision={(decision) => decisionChanged(opportunity.job.id, decision)}
            />
          ))}
        </div>
      ) : (
        emptyState
      )}
      <input type="hidden" value={profileId} readOnly aria-hidden="true" />
    </section>
  );
}
