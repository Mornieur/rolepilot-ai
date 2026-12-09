'use client';

import Link from 'next/link';
import { useActionState, useEffect, useId, useRef, useState } from 'react';

import { Alert, Badge, Button, Surface, Textarea } from '@/components/feitoza-ui';
import { generateApplicationKitAction } from '@/features/application-kit/actions';
import { initialApplicationKitActionState } from '@/features/application-kit/action-state';
import { KIT_MAX_QUESTIONS, KIT_MAX_QUESTIONS_INPUT } from '@/features/application-kit/questions';
import type { ApplicationKit } from '@/features/application-kit/schema';
import type { StoredApplicationKit } from '@/features/application-kit/server/kits';

export type KitListItem = { kit: StoredApplicationKit; stale: boolean };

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
  jobUrl,
  jobClosed = false,
  resumeUpdatedAt,
  kits,
  loadError,
}: {
  profileId: string;
  jobId: string;
  jobTitle: string;
  jobUrl: string;
  jobClosed?: boolean;
  resumeUpdatedAt: string | null;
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
    ? 'Gerando o kit de candidatura…'
    : (announcement ?? (fresh ? 'Kit gerado. Ele aparece abaixo do botão.' : ''));

  return (
    <section id="application-kit" className="mt-8" aria-labelledby={headingId}>
      <h2 id={headingId} className="text-2xl font-semibold">
        Kit de candidatura
      </h2>
      <div role="status" aria-live="polite" className="sr-only">
        {live}
      </div>
      <Surface className="mt-4 grid gap-4 p-5 text-slate-900 dark:text-slate-100">
        {loadError ? null : jobClosed ? (
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Esta vaga foi encerrada na fonte, então nenhum kit novo é gerado.
            {kits.length > 0 ? ' Os kits anteriores continuam abaixo.' : ''}
          </p>
        ) : resumeUpdatedAt === null ? (
          <Alert variant="info" title="Falta o currículo-base" {...quiet}>
            <p>Este perfil ainda não tem currículo-base. Cadastre-o para gerar o kit.</p>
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
              if (pending || submitting.current) {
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
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Para montar o kit, enviamos ao Gemini o currículo-base deste perfil (salvo em{' '}
              {dateTime(resumeUpdatedAt)}), a descrição desta vaga e as perguntas que você colar,
              exceto as pessoais. Seu nome e contato ficam de fora. O kit só reaproveita trechos do
              seu currículo e da vaga; revise tudo antes de usar.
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
              <Button type="submit" aria-disabled={pending}>
                {pending ? 'Gerando kit…' : 'Gerar kit de candidatura'}
              </Button>
            </div>
          </form>
        )}

        {state.status === 'error' && state.message && (
          <Alert variant="danger" title="Kit não gerado" role="alert">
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
            item={latest}
            jobTitle={jobTitle}
            announce={announce}
            title={fresh ? 'Kit gerado agora' : 'Último kit'}
            headingRef={fresh ? freshHeading : undefined}
          />
        )}

        {previous.length > 0 && (
          <details className="rounded-md border border-slate-200 dark:border-slate-700 p-3">
            <summary className="cursor-pointer text-sm font-medium">
              Versões anteriores ({previous.length})
            </summary>
            <div className="mt-3 grid gap-4">
              {previous.map((item) => (
                <details
                  key={item.kit.id}
                  className="rounded-md border border-slate-200 dark:border-slate-700 p-3"
                >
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

        {!jobClosed && (
          <p className="text-sm text-slate-600 dark:text-slate-300">
            O RolePilot não envia candidaturas. Copie o que quiser e candidate-se pelo{' '}
            <a href={jobUrl} target="_blank" rel="noreferrer" className="font-medium underline">
              site da vaga <span className="sr-only">(abre em nova aba)</span>
            </a>
            .
          </p>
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
        <span className="text-sm text-amber-800 dark:text-amber-200">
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
  const { kit } = item;
  const content: ApplicationKit = kit.kit;
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const headingId = useId();

  async function downloadPdf() {
    if (exporting) return;
    setExporting(true);
    setExportError(false);
    try {
      const { renderResumePdf } = await import('@/features/resume/pdf/resume-pdf');
      const blob = await renderResumePdf({
        title: `Currículo — ${jobTitle}`,
        content: content.tailoredResume,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `curriculo-adaptado-${slug(jobTitle)}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1_000);
      announce('PDF do currículo adaptado baixado.');
    } catch {
      setExportError(true);
      announce('Não foi possível gerar o PDF. Tente novamente.');
    } finally {
      setExporting(false);
    }
  }

  const prose =
    'rounded-md bg-slate-100 dark:bg-slate-900 p-3 font-sans text-sm whitespace-pre-wrap [overflow-wrap:anywhere] text-slate-900 dark:text-slate-100';

  return (
    <article className="grid gap-5" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={headingId} ref={headingRef} tabIndex={-1} className="text-lg font-semibold">
          {title}
        </h3>
        {headingRef && (
          <span className="text-sm text-slate-600 dark:text-slate-300">
            em {dateTime(kit.createdAt)}
          </span>
        )}
        {item.stale && <Badge variant="warning">Currículo alterado depois desta versão</Badge>}
      </div>

      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="font-semibold">Currículo adaptado</h4>
          <CopyButton
            text={content.tailoredResume}
            label={`Copiar currículo adaptado${versionSuffix}`}
            done="Currículo adaptado copiado."
            announce={announce}
          />
          <Button
            type="button"
            variant="secondary"
            aria-label={`Baixar PDF do currículo adaptado${versionSuffix}`}
            aria-disabled={exporting}
            onClick={() => void downloadPdf()}
          >
            {exporting ? 'Gerando PDF…' : 'Baixar PDF'}
          </Button>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Mesmos trechos do seu currículo, reorganizados para esta vaga.
        </p>
        {exportError && (
          <p className="text-sm text-amber-800 dark:text-amber-200">
            Não foi possível gerar o PDF. Tente novamente.
          </p>
        )}
        <pre
          tabIndex={0}
          aria-label={`Currículo adaptado${versionSuffix}`}
          className="max-h-96 overflow-auto rounded-md bg-slate-100 dark:bg-slate-900 p-3 text-sm whitespace-pre-wrap [overflow-wrap:anywhere] text-slate-900 dark:text-slate-100"
        >
          {content.tailoredResume}
        </pre>
      </div>

      {content.requirementMatches.length > 0 && (
        <div className="grid gap-2">
          <h4 className="font-semibold">O que a vaga pede e onde aparece no seu currículo</h4>
          <ul className="grid gap-2 text-sm">
            {content.requirementMatches.map((match, index) => (
              <li key={`${index}-${match.quote}`}>
                <q>{match.quote}</q>
                <ul className="mt-1 list-disc pl-5 text-slate-600 dark:text-slate-300">
                  {match.evidence.map((text, evidenceIndex) => (
                    <li key={`${evidenceIndex}-${text}`}>{text}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="font-semibold">Carta de apresentação</h4>
          <CopyButton
            text={content.coverLetter}
            label={`Copiar carta${versionSuffix}`}
            done="Carta copiada."
            announce={announce}
          />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Rascunho curto feito só com trechos do seu currículo. Ajuste o tom antes de enviar.
        </p>
        <pre className={prose}>{content.coverLetter}</pre>
      </div>

      <div className="grid gap-2">
        <h4 className="font-semibold">Respostas de formulário</h4>
        <ol className="grid gap-3 text-sm">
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
                  <span className="text-slate-600 dark:text-slate-300">
                    {answer.reason === 'personal'
                      ? 'É uma informação pessoal (como salário, disponibilidade ou autorização de trabalho). Responda você.'
                      : 'Não encontramos isso no seu currículo. Responda você.'}
                  </span>
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>
    </article>
  );
}
