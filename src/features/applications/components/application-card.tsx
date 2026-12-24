'use client';

import Link from 'next/link';
import { startTransition, useRef, useState } from 'react';
import { Alert, Badge, Button, Card, Select, Textarea } from '@/components/feitoza-ui';
import { PendingLabel } from '@/components/pending-label';
import {
  changeApplicationStageAction,
  saveApplicationNotesAction,
  undoApplicationStageAction,
} from '@/features/applications/actions';
import {
  initialApplicationNotesActionState,
  initialApplicationStageActionState,
  type ApplicationStageActionState,
} from '@/features/applications/action-state';
import {
  APPLICATION_NOTES_MAX,
  applicationStageHints,
  applicationStageLabels,
  applicationStages,
  isApplicationStage,
  type ApplicationEvent,
  type ApplicationStage,
  type TrackedApplication,
} from '@/features/applications/types';

const dateTime = (value: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(value));

const date = (value: string) =>
  new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeZone: 'America/Sao_Paulo' }).format(
    new Date(value),
  );

const stageVariant = (stage: ApplicationStage) =>
  stage === 'offer'
    ? 'success'
    : stage === 'rejected'
      ? 'danger'
      : stage === 'withdrawn'
        ? 'neutral'
        : 'primary';

export function describeEvent(event: ApplicationEvent) {
  const to = applicationStageLabels[event.toStage];
  const from = event.fromStage ? applicationStageLabels[event.fromStage] : null;
  const when = dateTime(event.createdAt);
  if (event.kind === 'created') return `Candidatura registrada · ${when}`;
  if (event.kind === 'imported') return 'Incluída no acompanhamento (data real desconhecida)';
  if (event.kind === 'correction') return `Correção: voltou de ${from ?? '—'} para ${to} · ${when}`;
  return `De ${from ?? '—'} para ${to} · ${when}`;
}

// Focus rings and links use the semantic tokens, so they follow the theme with the card.
const focusRing =
  'rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface';
const linkClass = `inline-block py-1 text-link underline underline-offset-4 ${focusRing}`;

export function ApplicationCard({ application }: { application: TrackedApplication }) {
  const { id, profileId, jobId, job } = application;
  const [stage, setStage] = useState(application.stage);
  const [selected, setSelected] = useState(application.stage);
  const [events, setEvents] = useState(application.events);
  const [canUndo, setCanUndo] = useState(application.canUndo);
  const [stagePending, setStagePending] = useState<'change' | 'undo' | null>(null);
  const [stageResult, setStageResult] = useState(initialApplicationStageActionState);
  const [notes, setNotes] = useState(application.notes);
  const [notesPending, setNotesPending] = useState(false);
  const [notesResult, setNotesResult] = useState(initialApplicationNotesActionState);
  const stageBusy = useRef(false);
  const notesBusy = useRef(false);

  const lastEvent = events.length ? events[events.length - 1] : null;
  // An imported application's only event is the migration time, not a real change: hide it.
  const lastChangedAt =
    lastEvent?.kind === 'imported' ? null : (lastEvent?.createdAt ?? application.lastChangedAt);
  const opportunityHref = `/opportunities/${encodeURIComponent(jobId)}?profileId=${encodeURIComponent(profileId)}`;

  function adopt(result: ApplicationStageActionState) {
    const nextStage = result.stage ?? stage;
    if (result.stage) setStage(result.stage);
    if (result.events) setEvents(result.events);
    if (result.canUndo !== undefined) setCanUndo(result.canUndo);
    // On failure the select returns to the persisted stage.
    setSelected(nextStage);
  }

  function runStage(kind: 'change' | 'undo') {
    if (stageBusy.current) return;
    stageBusy.current = true;
    setStagePending(kind);
    setStageResult(initialApplicationStageActionState);
    const formData = new FormData();
    formData.set('profileId', profileId);
    formData.set('jobId', jobId);
    formData.set('expectedStage', stage);
    formData.set('requestId', crypto.randomUUID());
    if (kind === 'change') formData.set('stage', selected);
    startTransition(async () => {
      try {
        const action =
          kind === 'change' ? changeApplicationStageAction : undoApplicationStageAction;
        const result = await action(initialApplicationStageActionState, formData);
        adopt(result);
        setStageResult(result);
      } catch {
        setSelected(stage);
        setStageResult({
          status: 'error',
          message: 'Não foi possível atualizar a etapa. Tente novamente.',
        });
      } finally {
        stageBusy.current = false;
        setStagePending(null);
      }
    });
  }

  function runNotes() {
    if (notesBusy.current) return;
    notesBusy.current = true;
    setNotesPending(true);
    setNotesResult(initialApplicationNotesActionState);
    const formData = new FormData();
    formData.set('profileId', profileId);
    formData.set('jobId', jobId);
    formData.set('notes', notes);
    startTransition(async () => {
      try {
        setNotesResult(
          await saveApplicationNotesAction(initialApplicationNotesActionState, formData),
        );
      } catch {
        setNotesResult({ status: 'error', message: 'Não foi possível salvar as notas.' });
      } finally {
        notesBusy.current = false;
        setNotesPending(false);
      }
    });
  }

  const stageMessage =
    stageResult.status === 'success'
      ? (stageResult.message ?? 'Etapa atualizada.')
      : stageResult.status === 'error'
        ? stageResult.message
        : null;
  const notesMessage =
    notesResult.status === 'success'
      ? (notesResult.message ?? 'Notas salvas.')
      : notesResult.status === 'error'
        ? notesResult.message
        : null;
  const hints = applicationStages.filter((item) => applicationStageHints[item]);

  return (
    <article aria-labelledby={`application-${id}-title`}>
      <Card className="p-4 text-fg sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h2 id={`application-${id}-title`} className="break-words text-lg font-semibold">
              {job.title}
            </h2>
            <p className="mt-1 text-sm text-fg-muted">
              {job.companyName ?? 'Empresa não informada'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={stageVariant(stage)}>{applicationStageLabels[stage]}</Badge>
            {!job.isActive && <Badge variant="warning">Vaga encerrada</Badge>}
            {application.decisionUndone && <Badge variant="neutral">Marcação desfeita</Badge>}
          </div>
        </div>
        {application.decisionUndone && (
          <p className="mt-3 text-sm text-fg-muted">
            A marcação “Candidatada” foi desfeita na triagem. Este acompanhamento continua salvo;
            marque “Candidatada” em Ver oportunidade para ligá-lo de novo à decisão.
          </p>
        )}
        <p className="mt-3 text-sm text-fg-muted">
          {application.appliedAt
            ? `Candidatada em ${date(application.appliedAt)}`
            : 'Data da candidatura desconhecida'}
          {lastChangedAt && ` · Última mudança em ${dateTime(lastChangedAt)}`}
        </p>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium">
          <Link href={opportunityHref} className={linkClass}>
            Ver oportunidade
          </Link>
          {job.originalUrl && (
            <a
              href={job.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={linkClass}
            >
              Abrir vaga original <span className="sr-only">(abre em nova aba)</span>
            </a>
          )}
          {application.hasKit && (
            <Link href={`${opportunityHref}#application-kit`} className={linkClass}>
              Ver kit de candidatura
            </Link>
          )}
        </div>

        <div className="mt-5 grid gap-2">
          <form
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              runStage('change');
            }}
          >
            <div className="min-w-0 sm:w-64">
              <Select
                id={`stage-${id}`}
                label="Etapa"
                value={selected}
                fullWidth
                aria-describedby={`stage-${id}-hints`}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  if (isApplicationStage(value)) setSelected(value);
                }}
              >
                {applicationStages.map((item) => (
                  <option key={item} value={item}>
                    {applicationStageLabels[item]}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              type="submit"
              disabled={stagePending !== null || selected === stage}
              aria-busy={stagePending === 'change'}
            >
              <PendingLabel pending={stagePending === 'change'} pendingText="Salvando…">
                Salvar etapa
              </PendingLabel>
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={!canUndo || stagePending !== null}
              aria-busy={stagePending === 'undo'}
              onClick={() => runStage('undo')}
            >
              <PendingLabel pending={stagePending === 'undo'} pendingText="Desfazendo…">
                Desfazer última mudança
              </PendingLabel>
            </Button>
          </form>
          <ul id={`stage-${id}-hints`} className="text-sm text-fg-muted">
            {hints.map((item) => (
              <li key={item}>
                {applicationStageLabels[item]}: {applicationStageHints[item]}
              </li>
            ))}
            {!canUndo && <li>Ainda não há mudança de etapa para desfazer.</li>}
          </ul>
          {/* Always mounted, so both the progress and the result are announced. */}
          <p role="status" aria-live="polite" className="min-h-5 text-sm">
            {stagePending === 'change'
              ? 'Salvando etapa…'
              : stagePending === 'undo'
                ? 'Desfazendo a última mudança…'
                : stageResult.status === 'success'
                  ? stageMessage
                  : ''}
          </p>
          {stageResult.status === 'error' && (
            <Alert variant="danger" role="alert">
              {stageMessage}
            </Alert>
          )}
        </div>

        <details className="mt-4">
          <summary className={`cursor-pointer py-2 text-sm font-semibold ${focusRing}`}>
            Histórico ({events.length})
          </summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
            {events.map((event) => (
              <li key={event.id}>{describeEvent(event)}</li>
            ))}
          </ol>
        </details>

        <form
          className="mt-4 grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            runNotes();
          }}
        >
          <Textarea
            id={`notes-${id}`}
            label="Notas"
            rows={3}
            maxLength={APPLICATION_NOTES_MAX}
            value={notes}
            onChange={(event) => setNotes(event.currentTarget.value)}
            aria-describedby={`notes-${id}-count`}
            fullWidth
            resize="vertical"
          />
          <p id={`notes-${id}-count`} className="text-sm text-fg-muted">
            <span aria-hidden="true">
              {notes.length}/{APPLICATION_NOTES_MAX}
            </span>
            <span className="sr-only">
              {notes.length} de {APPLICATION_NOTES_MAX} caracteres
            </span>
          </p>
          <div>
            <Button type="submit" disabled={notesPending} aria-busy={notesPending}>
              <PendingLabel pending={notesPending} pendingText="Salvando…">
                Salvar notas
              </PendingLabel>
            </Button>
          </div>
          <p role="status" aria-live="polite" className="min-h-5 text-sm">
            {notesPending
              ? 'Salvando notas…'
              : notesResult.status === 'success'
                ? notesMessage
                : ''}
          </p>
          {notesResult.status === 'error' && (
            <Alert variant="danger" role="alert">
              {notesMessage}
            </Alert>
          )}
        </form>
      </Card>
    </article>
  );
}
