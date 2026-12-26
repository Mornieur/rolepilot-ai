'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from 'react';

import { Button } from '@/components/feitoza-ui';
import { textLink } from '@/components/button-styles';
import { saveJobStatusAction, undoJobStatusAction } from '@/features/job-actions/actions';
import {
  initialJobStatusActionState,
  type JobStatusActionState,
} from '@/features/job-actions/action-state';
import { jobDecisionLabels } from '@/features/job-actions/status-presentation';
import { applicationStageLabels, isApplicationStage } from '@/features/applications/types';
import { jobUserStatuses, type JobUserStatus } from '@/types/domain';

type Decision = Exclude<JobUserStatus, 'new'>;

const order: Decision[] = ['saved', 'applied', 'ignored', 'rejected'];
const labels: Record<Decision, string> = {
  saved: 'Salvar',
  applied: 'Já me candidatei',
  ignored: 'Ignorar',
  rejected: 'Não tenho interesse',
};
/** The active decision's own control reverts it. */
const undoLabels: Record<Decision, string> = {
  saved: 'Remover dos salvos',
  applied: 'Desfazer marcação de candidatura',
  ignored: 'Desfazer ignorar',
  rejected: 'Desfazer “Não tenho interesse”',
};
const savingLabels: Record<Decision, string> = {
  saved: 'Salvando…',
  applied: 'Marcando candidatura…',
  ignored: 'Ignorando…',
  rejected: 'Registrando…',
};
const undoingLabels: Record<Decision, string> = {
  saved: 'Removendo dos salvos…',
  applied: 'Desfazendo a marcação…',
  ignored: 'Desfazendo…',
  rejected: 'Desfazendo…',
};

const isStatus = (value: unknown): value is JobUserStatus =>
  typeof value === 'string' && (jobUserStatuses as readonly string[]).includes(value);

type Pending = { kind: 'save' | 'undo'; status: Decision } | null;

/**
 * The person's decision on one job. Every action waits for the server: the shown decision, the
 * callers' badges and counts change only with the persisted answer. While one request runs, all
 * decision buttons are disabled (no second click races the first); the server side is safe to
 * repeat as well (upsert, and a conditional undo).
 *
 * `compact` is for lists: "Salvar" stays next to the card's main link (`lead`), and the other
 * decisions wait under "Mais ações". The card shows the decision itself, so it is only read out here.
 * `appliedOnly` is the end of the job page: just the mark that the person applied.
 *
 * Without `onChange`, the page is refreshed after a change so the server-rendered parts (the
 * header badge, the application panel) follow.
 */
export function JobStatusControls({
  profileId,
  jobId,
  currentStatus = 'new',
  onChange,
  variant = 'full',
  lead,
}: {
  profileId: string;
  jobId: string;
  currentStatus?: JobUserStatus;
  onChange?: (status: JobUserStatus) => void;
  variant?: 'full' | 'compact' | 'appliedOnly';
  /** Shown before the decisions, in the same row. */
  lead?: ReactNode;
}) {
  const router = useRouter();
  const [decision, setDecision] = useState<JobUserStatus>(currentStatus);
  const [pending, setPending] = useState<Pending>(null);
  const [, startTransition] = useTransition();
  const [result, setResult] = useState<JobStatusActionState>(initialJobStatusActionState);
  const [confirmStage, setConfirmStage] = useState<string | null>(null);
  const confirmHeading = useRef<HTMLHeadingElement>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const buttons = useRef<Partial<Record<Decision, HTMLButtonElement | null>>>({});
  const moreButton = useRef<HTMLButtonElement>(null);
  const trackingLink = useRef<HTMLAnchorElement>(null);
  /** The decision whose button had the focus when its request started. */
  const returnFocus = useRef<Decision | null>(null);
  const statusId = useId();
  const confirmId = useId();

  // A refreshed server value (another tab, a router refresh) wins when nothing is in flight.
  const [seenStatus, setSeenStatus] = useState(currentStatus);
  if (seenStatus !== currentStatus) {
    // Changed elsewhere (the other control on this page): the last answer here is out of date.
    if (!pending && currentStatus !== decision) {
      setResult(initialJobStatusActionState);
      setConfirmStage(null);
    }
    setSeenStatus(currentStatus);
    if (!pending) setDecision(currentStatus);
  }

  useEffect(() => {
    if (confirmStage) confirmHeading.current?.focus();
  }, [confirmStage]);

  // A loading button is disabled, and the browser drops its focus: give it back afterwards.
  useEffect(() => {
    if (pending || confirmStage !== null || !returnFocus.current) return;
    const target =
      buttons.current[returnFocus.current] ?? moreButton.current ?? trackingLink.current;
    returnFocus.current = null;
    if (!document.activeElement || document.activeElement === document.body) target?.focus();
  }, [pending, confirmStage]);

  function apply(next: JobStatusActionState) {
    setResult(next);
    if (isStatus(next.current) && next.status !== 'confirm') {
      setDecision(next.current);
      onChange?.(next.current);
      if (!onChange) router.refresh();
    }
  }

  function run(kind: 'save' | 'undo', status: Decision, confirmed = false) {
    if (pending) return;
    returnFocus.current = status;
    setPending({ kind, status });
    setResult(initialJobStatusActionState);
    const formData = new FormData();
    formData.set('profileId', profileId);
    formData.set('jobId', jobId);
    if (kind === 'save') formData.set('status', status);
    else {
      formData.set('expected', status);
      if (confirmed) formData.set('confirmed', '1');
    }
    startTransition(async () => {
      let next: JobStatusActionState;
      try {
        next =
          kind === 'save'
            ? await saveJobStatusAction(initialJobStatusActionState, formData)
            : await undoJobStatusAction(initialJobStatusActionState, formData);
      } catch {
        next = {
          status: 'error',
          message:
            kind === 'save'
              ? 'Não foi possível salvar a decisão. Verifique a conexão e tente de novo.'
              : 'Não foi possível desfazer a decisão. Nada mudou; tente de novo.',
        };
      }
      setPending(null);
      if (next.status === 'confirm') {
        setConfirmStage(next.applicationStage ?? '');
        return;
      }
      setConfirmStage(null);
      apply(next);
    });
  }

  const stageLabel =
    confirmStage && isApplicationStage(confirmStage) ? applicationStageLabels[confirmStage] : null;

  const compact = variant === 'compact';
  const shown = order.filter((status) =>
    variant === 'appliedOnly'
      ? status === 'applied' && decision !== 'applied'
      : !compact || moreOpen || status === 'saved' || status === decision,
  );

  return (
    <div className="mt-3">
      {variant === 'full' && <h3 className="text-sm font-semibold">Sua decisão</h3>}
      {variant !== 'appliedOnly' && (
        <p id={statusId} className={compact ? 'sr-only' : 'mt-1 text-sm'}>
          Estado atual: <strong>{jobDecisionLabels[decision]}</strong>
        </p>
      )}
      <div
        className="mt-2 flex flex-wrap gap-2"
        role="group"
        aria-label={variant === 'appliedOnly' ? 'Registrar candidatura' : 'Sua decisão'}
      >
        {lead}
        {shown.map((status) => {
          const active = decision === status;
          const busy = pending?.status === status;
          return (
            <Button
              key={status}
              ref={(element) => {
                buttons.current[status] = element;
              }}
              type="button"
              variant={active && !compact ? 'primary' : 'secondary'}
              loading={busy}
              disabled={pending !== null || (confirmStage !== null && status !== 'applied')}
              aria-describedby={active ? statusId : undefined}
              aria-expanded={active && status === 'applied' ? confirmStage !== null : undefined}
              aria-controls={active && status === 'applied' && confirmStage ? confirmId : undefined}
              onClick={() => run(active ? 'undo' : 'save', status)}
            >
              {busy
                ? pending?.kind === 'undo'
                  ? undoingLabels[status]
                  : savingLabels[status]
                : active
                  ? undoLabels[status]
                  : labels[status]}
            </Button>
          );
        })}
        {compact && (
          <Button
            ref={moreButton}
            type="button"
            variant="ghost"
            // Fits beside the other two on a 360 px phone.
            className="px-2!"
            aria-expanded={moreOpen}
            disabled={pending !== null}
            onClick={() => setMoreOpen(!moreOpen)}
          >
            {moreOpen ? 'Menos ações' : 'Mais ações'}
          </Button>
        )}
      </div>
      {confirmStage !== null && (
        <section
          id={confirmId}
          aria-labelledby={`${confirmId}-title`}
          className="mt-3 rounded-lg border border-warning-line bg-warning-subtle p-4 text-sm"
        >
          <h5
            id={`${confirmId}-title`}
            ref={confirmHeading}
            tabIndex={-1}
            className="font-semibold outline-none"
          >
            Desfazer a marcação de candidatura?
          </h5>
          <p className="mt-1">
            Muda só a sua decisão no RolePilot: a vaga volta para “Sem decisão”. Nada é enviado à
            empresa.
          </p>
          <p className="mt-1">
            O acompanhamento em Candidaturas continua salvo
            {stageLabel ? `, na etapa “${stageLabel}”,` : ''} com o histórico e as notas. Se marcar
            “Já me candidatei” de novo, ele volta a ficar ligado a esta decisão.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              loading={pending !== null}
              onClick={() => run('undo', 'applied', true)}
            >
              {pending !== null ? undoingLabels.applied : 'Desfazer marcação'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={pending !== null}
              onClick={() => {
                setConfirmStage(null);
                buttons.current.applied?.focus();
              }}
            >
              Manter como candidatada
            </Button>
          </div>
        </section>
      )}
      {variant === 'full' && (
        <p className="mt-2 text-sm text-fg-muted">
          “Já me candidatei” inicia o acompanhamento. “Não tenho interesse” é triagem sua, não
          recusa da empresa. Toque na decisão ativa para desfazê-la.
        </p>
      )}
      {decision === 'applied' && (
        <p className="mt-2 text-sm">
          {variant === 'appliedOnly' && 'Candidatura registrada. '}
          <Link
            ref={trackingLink}
            href={`/applications?profileId=${encodeURIComponent(profileId)}`}
            className={textLink}
          >
            Ver em Candidaturas
          </Link>
        </p>
      )}
      <p className="mt-1 text-sm" role="status">
        {pending
          ? pending.kind === 'undo'
            ? undoingLabels[pending.status]
            : savingLabels[pending.status]
          : result.status === 'success'
            ? result.message
            : ''}
      </p>
      {result.status === 'error' && (
        <p role="alert" className="mt-1 text-sm text-danger-fg">
          {result.message}
        </p>
      )}
    </div>
  );
}
