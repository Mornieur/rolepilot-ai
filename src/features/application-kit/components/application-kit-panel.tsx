'use client';

import Link from 'next/link';
import { useActionState, useEffect, useId, useRef, useState } from 'react';

import { Alert, Badge, Button, Surface, Textarea } from '@/components/feitoza-ui';
import {
  generateApplicationKitAction,
  saveKitResumeAction,
} from '@/features/application-kit/actions';
import {
  initialApplicationKitActionState,
  initialKitResumeEditState,
} from '@/features/application-kit/action-state';
import type { KitStep } from '@/features/application-kit/insights';
import { KIT_MAX_QUESTIONS, KIT_MAX_QUESTIONS_INPUT } from '@/features/application-kit/questions';
import type { ApplicationKit } from '@/features/application-kit/schema';
import type { StoredApplicationKit } from '@/features/application-kit/server/kits';
import { unsupportedCharacters } from '@/features/resume/pdf/blocks';
import { RESUME_MAX_CHARS } from '@/features/resume/schema';
import { Disclosure } from '@/components/disclosure';
import { PendingLabel } from '@/components/pending-label';

export type KitListItem = { kit: StoredApplicationKit; stale: boolean };

const stepLinks: Record<KitStep['id'], { label: string; href: string }> = {
  analysis: { label: 'Análise da vaga com IA', href: '#analysis' },
  research: { label: 'Pesquisa da empresa', href: '#research' },
};

const dateTime = (value: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(value));

const slug = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'vaga';

const shorten = (text: string, max = 80) => (text.length > max ? `${text.slice(0, max)}…` : text);

/** FeitozaUI Alerts default to a polite region; only errors announce themselves here. */
const quiet = { role: 'note', 'aria-live': 'off' as const };

type Announce = (message: string) => void;

export function ApplicationKitPanel({
  profileId,
  jobId,
  jobTitle,
  jobClosed = false,
  resumeUpdatedAt,
  steps = [],
  kits,
  loadError,
}: {
  profileId: string;
  jobId: string;
  jobTitle: string;
  jobClosed?: boolean;
  resumeUpdatedAt: string | null;
  /** What this page asks for before a résumé can be generated. */
  steps?: KitStep[];
  kits: KitListItem[];
  loadError?: string | null;
}) {
  const [state, formAction, pending] = useActionState(
    generateApplicationKitAction,
    initialApplicationKitActionState,
  );
  // `null` while a generation is the latest event: the live region then reads the server result.
  const [announcement, setAnnouncement] = useState<string | null>('');
  // Controlled, so the questions survive the form reset React applies after an action.
  const [questions, setQuestions] = useState('');
  const requestId = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);
  const freshHeading = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  const blocked = steps.some((step) => !step.done);

  // Released when the server answers, so a second click during the request is ignored. A new
  // kit takes focus, so it is not left off screen.
  useEffect(() => {
    submitting.current = false;
    if (state.status === 'success') freshHeading.current?.focus();
  }, [state]);

  // Repeating the same message (copying twice) still changes the region, so it is read again.
  const announce: Announce = (message) =>
    setAnnouncement((previous) => (previous === message ? `${message} ` : message));

  const fresh = state.status === 'success' && state.kit ? state.kit : null;
  const latest: KitListItem | null = fresh ? { kit: fresh, stale: false } : (kits[0] ?? null);
  const previous = kits.filter((item) => item.kit.id !== latest?.kit.id);
  const live = pending
    ? 'Gerando o currículo para esta vaga…'
    : (announcement ??
      (fresh ? 'Currículo gerado. Ele aparece abaixo do botão, pronto para revisar.' : ''));

  return (
    <section id="application-kit" className="mt-8 scroll-mt-20" aria-labelledby={headingId}>
      <h2 id={headingId} className="text-2xl font-semibold">
        Currículo e kit para esta vaga
      </h2>
      <p className="mt-1 text-sm text-fg-muted">
        Gere, revise e baixe o PDF. Seu currículo-base não muda.
      </p>
      <div role="status" aria-live="polite" className="sr-only">
        {live}
      </div>
      <Surface className="mt-4 grid gap-4 p-5 text-fg">
        {loadError ? null : jobClosed ? (
          <p className="text-sm text-fg-muted">
            Esta vaga foi encerrada na fonte, então nenhum kit novo é gerado.
            {kits.length > 0 ? ' Os kits anteriores continuam abaixo.' : ''}
          </p>
        ) : resumeUpdatedAt === null ? (
          <Alert variant="info" title="Falta o currículo-base" {...quiet}>
            <p>
              Este perfil ainda não tem currículo-base. Cadastre-o para gerar o currículo desta
              vaga.
            </p>
            <Link
              className="mt-2 inline-block font-medium underline"
              href={`/profiles/resume?profileId=${encodeURIComponent(profileId)}`}
            >
              Cadastrar currículo-base
            </Link>
          </Alert>
        ) : (
          <form
            action={formAction}
            className="grid gap-3"
            onSubmit={(event) => {
              // One generation per click: ignore repeated submits while one is running.
              if (blocked || pending || submitting.current) {
                event.preventDefault();
                return;
              }
              submitting.current = true;
              if (requestId.current) requestId.current.value = crypto.randomUUID();
              setAnnouncement(null);
            }}
          >
            <input type="hidden" name="profileId" value={profileId} />
            <input type="hidden" name="jobId" value={jobId} />
            <input ref={requestId} type="hidden" name="requestId" defaultValue="" />
            {blocked && (
              <div id={`${headingId}-steps`} className="text-sm">
                <p className="font-medium">
                  Para liberar o currículo, conclua o que falta. É isso que mostra o que destacar:
                </p>
                <ul className="mt-2 grid gap-2">
                  {steps.map(({ id, done }) => (
                    <li key={id} className="flex flex-wrap items-center gap-2">
                      <Badge variant={done ? 'success' : 'warning'}>
                        {done ? 'Pronta' : 'Falta'}
                      </Badge>
                      {done ? (
                        stepLinks[id].label
                      ) : (
                        <a
                          className="text-link underline underline-offset-4"
                          href={stepLinks[id].href}
                        >
                          {stepLinks[id].label}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="text-sm text-fg-muted">
              Para montar o kit, enviamos ao Gemini o currículo-base deste perfil (salvo em{' '}
              {dateTime(resumeUpdatedAt)}), a descrição desta vaga, um resumo da análise e da
              pesquisa acima e as perguntas que você colar, exceto as pessoais. As linhas de nome e
              contato do topo ficam de fora. O resultado só reaproveita trechos do seu currículo e
              da vaga; revise tudo antes de usar.
            </p>
            <Textarea
              id="kit-questions"
              name="questions"
              label="Perguntas do formulário (opcional)"
              helperText={`Uma por linha, até ${KIT_MAX_QUESTIONS}. Sem perguntas, usamos quatro perguntas comuns.`}
              rows={4}
              maxLength={KIT_MAX_QUESTIONS_INPUT}
              value={questions}
              onChange={(event) => setQuestions(event.currentTarget.value)}
              fullWidth
              resize="vertical"
            />
            <div>
              {/* aria-disabled keeps focus on the button while the request runs. */}
              <Button
                type="submit"
                // One highlighted action at a time: with a version ready, that is the PDF.
                variant={blocked || latest ? 'secondary' : 'primary'}
                disabled={blocked}
                aria-disabled={pending}
                aria-describedby={blocked ? `${headingId}-steps` : undefined}
              >
                <PendingLabel pending={pending} pendingText="Gerando currículo…">
                  {latest ? 'Gerar nova versão para esta vaga' : 'Gerar currículo para esta vaga'}
                </PendingLabel>
              </Button>
            </div>
          </form>
        )}

        {state.status === 'error' && state.message && (
          <Alert variant="danger" title="Currículo não gerado" role="alert">
            {state.message}
            {latest ? ' A versão anterior continua abaixo.' : ''}
          </Alert>
        )}
        {loadError && (
          <Alert variant="warning" title="Kit indisponível" role="status">
            {loadError}
          </Alert>
        )}

        {latest && (
          <KitView
            key={latest.kit.id}
            item={latest}
            jobTitle={jobTitle}
            announce={announce}
            title={fresh ? 'Versão gerada agora' : 'Última versão'}
            headingRef={fresh ? freshHeading : undefined}
          />
        )}

        {previous.length > 0 && (
          <details className="rounded-md border border-line p-3">
            <summary className="cursor-pointer text-sm font-medium">
              Versões anteriores ({previous.length})
            </summary>
            <div className="mt-3 grid gap-4">
              {previous.map((item) => (
                <details key={item.kit.id} className="rounded-md border border-line p-3">
                  <summary className="cursor-pointer text-sm">
                    Gerado em {dateTime(item.kit.createdAt)}
                    {item.stale ? ' · currículo alterado depois' : ''}
                  </summary>
                  <KitView
                    item={item}
                    jobTitle={jobTitle}
                    announce={announce}
                    title={`Versão de ${dateTime(item.kit.createdAt)}`}
                    versionSuffix={` (versão de ${dateTime(item.kit.createdAt)})`}
                  />
                </details>
              ))}
            </div>
          </details>
        )}
      </Surface>
    </section>
  );
}

function CopyButton({
  text,
  label,
  done,
  announce,
}: {
  text: string;
  /** Accessible name; starts with the visible "Copiar". */
  label: string;
  /** What the live region says after copying, e.g. "Carta copiada." */
  done: string;
  announce: Announce;
}) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="secondary"
        aria-label={label}
        onClick={() =>
          void navigator.clipboard
            .writeText(text)
            .then(() => {
              setStatus('copied');
              announce(done);
              setTimeout(() => setStatus('idle'), 2_000);
            })
            .catch(() => {
              setStatus('failed');
              announce('Não foi possível copiar. Selecione o texto e copie manualmente.');
            })
        }
      >
        {status === 'copied' ? 'Copiado' : 'Copiar'}
      </Button>
      {status === 'failed' && (
        <span className="text-sm text-warning-fg">
          Não foi possível copiar. Selecione o texto e copie manualmente.
        </span>
      )}
    </span>
  );
}

function KitView({
  item,
  jobTitle,
  title,
  versionSuffix = '',
  headingRef,
  announce,
}: {
  item: KitListItem;
  jobTitle: string;
  title: string;
  versionSuffix?: string;
  headingRef?: React.Ref<HTMLHeadingElement>;
  announce: Announce;
}) {
  const [editState, editAction, saving] = useActionState(
    saveKitResumeAction,
    initialKitResumeEditState,
  );
  // The latest server answer wins over the row the page was rendered with.
  const kit = editState.kit ?? item.kit;
  const content: ApplicationKit = kit.kit;
  const resumeText = content.editedResume ?? content.tailoredResume;
  const [draft, setDraft] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const [omitted, setOmitted] = useState<string[]>([]);
  const editButton = useRef<HTMLButtonElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const editing = draft !== null;
  useEffect(() => {
    if (editing) editor.current?.focus();
  }, [editing]);
  // Close the editor only after the server confirms; a failed save keeps the draft on screen.
  const [seen, setSeen] = useState(editState);
  if (seen !== editState) {
    setSeen(editState);
    if (editState.status === 'success') setDraft(null);
  }
  useEffect(() => {
    if (editState.status === 'success') editButton.current?.focus();
  }, [editState]);
  const headingId = useId();

  async function downloadPdf() {
    if (exporting) return;
    setExporting(true);
    setExportError(false);
    try {
      const { renderResumePdf } = await import('@/features/resume/pdf/resume-pdf');
      const blob = await renderResumePdf({
        title: `Currículo — ${jobTitle}`,
        content: resumeText,
      });
      const left = unsupportedCharacters(resumeText);
      setOmitted(left);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `curriculo-adaptado-${slug(jobTitle)}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1_000);
      announce(
        left.length
          ? `PDF baixado. Ficaram de fora caracteres que a fonte não tem: ${left.join(' ')}`
          : 'PDF do currículo adaptado baixado.',
      );
    } catch {
      setExportError(true);
      announce('Não foi possível gerar o PDF. Tente novamente.');
    } finally {
      setExporting(false);
    }
  }

  const prose =
    'rounded-md bg-surface-sunken p-3 font-sans text-sm whitespace-pre-wrap [overflow-wrap:anywhere] text-fg';

  return (
    <article className="grid gap-5" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={headingId} ref={headingRef} tabIndex={-1} className="text-lg font-semibold">
          {title}
        </h3>
        {headingRef && <span className="text-sm text-fg-muted">em {dateTime(kit.createdAt)}</span>}
        {item.stale && <Badge variant="warning">Currículo alterado depois desta versão</Badge>}
      </div>

      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="font-semibold">Currículo adaptado</h4>
          {content.editedResume && <Badge variant="info">Editado por você</Badge>}
        </div>
        <p className="text-sm text-fg-muted">
          {content.editedResume
            ? 'Sua revisão. O PDF e a cópia usam este texto; a versão gerada continua guardada.'
            : 'Mesmos trechos do seu currículo, reorganizados para esta vaga. Revise antes de baixar.'}
        </p>
        {editing ? (
          <form action={editAction} className="grid gap-3">
            <input type="hidden" name="kitId" value={kit.id} />
            <input type="hidden" name="profileId" value={kit.profileId} />
            <input type="hidden" name="jobId" value={kit.jobId} />
            <Textarea
              ref={editor}
              id={`${headingId}-editor`}
              name="content"
              label={`Revisar currículo da vaga${versionSuffix}`}
              helperText={`Use "# " para títulos e "- " para itens. Inclua só o que for verdade. Até ${RESUME_MAX_CHARS.toLocaleString('pt-BR')} caracteres.`}
              rows={16}
              maxLength={RESUME_MAX_CHARS}
              value={draft ?? ''}
              onChange={(event) => setDraft(event.currentTarget.value)}
              fullWidth
              resize="vertical"
            />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" loading={saving}>
                {saving ? 'Salvando…' : 'Salvar revisão'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={saving}
                onClick={() => {
                  setDraft(null);
                  announce('Edição cancelada. Nada mudou.');
                }}
              >
                Cancelar edição
              </Button>
            </div>
          </form>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant={versionSuffix ? 'secondary' : 'primary'}
                aria-label={`Baixar PDF do currículo adaptado${versionSuffix}`}
                aria-disabled={exporting}
                onClick={() => void downloadPdf()}
              >
                <PendingLabel pending={exporting} pendingText="Gerando PDF…">
                  Baixar PDF
                </PendingLabel>
              </Button>
              <Button
                ref={editButton}
                type="button"
                variant="secondary"
                aria-label={`Revisar e editar currículo adaptado${versionSuffix}`}
                disabled={saving}
                onClick={() => setDraft(resumeText)}
              >
                Revisar e editar
              </Button>
              <CopyButton
                text={resumeText}
                label={`Copiar currículo adaptado${versionSuffix}`}
                done="Currículo adaptado copiado."
                announce={announce}
              />
              {content.editedResume && (
                <form action={editAction}>
                  <input type="hidden" name="kitId" value={kit.id} />
                  <input type="hidden" name="profileId" value={kit.profileId} />
                  <input type="hidden" name="jobId" value={kit.jobId} />
                  <input type="hidden" name="restore" value="1" />
                  <Button type="submit" variant="secondary" loading={saving}>
                    {saving ? 'Restaurando…' : 'Desfazer minha edição'}
                  </Button>
                </form>
              )}
            </div>
            <pre
              tabIndex={0}
              aria-label={`Currículo adaptado${versionSuffix}`}
              className="max-h-96 overflow-auto rounded-md bg-surface-sunken p-3 font-sans text-sm whitespace-pre-wrap [overflow-wrap:anywhere] text-fg"
            >
              {resumeText}
            </pre>
          </>
        )}
        {editState.status === 'error' && editState.message && (
          <p role="alert" className="text-sm text-danger-fg">
            {editState.message}
          </p>
        )}
        {editState.status === 'success' && !editing && (
          <p role="status" className="text-sm text-fg-muted">
            {editState.message}
          </p>
        )}
        {exportError && (
          <p className="text-sm text-warning-fg">Não foi possível gerar o PDF. Tente novamente.</p>
        )}
        {omitted.length > 0 && (
          <p className="text-sm text-warning-fg">
            A fonte do PDF não tem estes caracteres, e eles ficaram de fora: {omitted.join(' ')}
          </p>
        )}
      </div>

      {content.requirementMatches.length > 0 && (
        <Disclosure
          headingLevel="h4"
          title="Requisitos do anúncio e evidências no currículo"
          hint={`${content.requirementMatches.filter((match) => match.evidence.length).length} de ${content.requirementMatches.length} com evidência`}
        >
          <ul className="mt-4 grid gap-3 text-sm">
            {[...content.requirementMatches]
              .sort((a, b) => Number(b.evidence.length > 0) - Number(a.evidence.length > 0))
              .map((match, index) => (
                <li key={`${index}-${match.quote}`} className="rounded-md border border-line p-3">
                  <Badge variant={match.evidence.length ? 'success' : 'warning'}>
                    {match.evidence.length ? 'Evidência encontrada' : 'Evidência não encontrada'}
                  </Badge>
                  <p className="mt-2 [overflow-wrap:anywhere]">
                    <span className="text-fg-muted">O anúncio pede: </span>
                    <q>{match.quote}</q>
                  </p>
                  {match.evidence.length ? (
                    <>
                      <p className="mt-2 text-fg-muted">No seu currículo:</p>
                      <ul className="mt-1 list-disc pl-5 [overflow-wrap:anywhere]">
                        {match.evidence.map((text, evidenceIndex) => (
                          <li key={`${evidenceIndex}-${text}`}>{text}</li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="mt-2 text-fg-muted">
                      A IA não apontou nenhum trecho do seu currículo. Se você tem essa experiência,
                      acrescente ao currículo-base.
                    </p>
                  )}
                </li>
              ))}
          </ul>
        </Disclosure>
      )}

      <Disclosure
        headingLevel="h4"
        title="Carta de apresentação"
        hint="Rascunho curto feito só com trechos do seu currículo"
      >
        <div className="mt-3 grid gap-2">
          <p className="text-sm text-fg-muted">Ajuste o tom antes de enviar.</p>
          <pre className={prose}>{content.coverLetter}</pre>
          <div>
            <CopyButton
              text={content.coverLetter}
              label={`Copiar carta${versionSuffix}`}
              done="Carta copiada."
              announce={announce}
            />
          </div>
        </div>
      </Disclosure>

      <Disclosure
        headingLevel="h4"
        title="Respostas de formulário"
        hint={(() => {
          const open = content.answers.filter((answer) => answer.status !== 'answered').length;
          return open
            ? `${open} de ${content.answers.length} precisam da sua resposta`
            : 'Todas com rascunho';
        })()}
      >
        <ol className="mt-4 grid gap-3 text-sm">
          {content.answers.map((answer, index) => (
            <li key={`${index}-${answer.question}`} className="grid gap-1">
              <p className="font-medium">{answer.question}</p>
              {answer.status === 'answered' && answer.answer ? (
                <div className="grid gap-1">
                  <pre className={prose}>{answer.answer}</pre>
                  <div>
                    <CopyButton
                      text={answer.answer}
                      label={`Copiar resposta: ${shorten(answer.question)}${versionSuffix}`}
                      done="Resposta copiada."
                      announce={announce}
                    />
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="warning">Precisa da sua resposta</Badge>
                  <span className="text-fg-muted">
                    {answer.reason === 'personal'
                      ? 'É uma informação pessoal (como salário, disponibilidade ou autorização de trabalho). Responda você.'
                      : 'Não encontramos isso no seu currículo. Responda você.'}
                  </span>
                </div>
              )}
            </li>
          ))}
        </ol>
      </Disclosure>
    </article>
  );
}
