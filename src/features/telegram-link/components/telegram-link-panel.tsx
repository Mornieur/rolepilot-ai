'use client';

import { startTransition, useEffect, useRef, useState } from 'react';
import { Alert, Badge, Button, Card } from '@/components/feitoza-ui';
import {
  createTelegramLinkAction,
  refreshTelegramStatusAction,
  unlinkTelegramAction,
} from '@/features/telegram-link/actions';
import {
  initialTelegramLinkActionState,
  type TelegramLinkActionState,
} from '@/features/telegram-link/action-state';
import { TELEGRAM_LINK_TTL_MINUTES, type TelegramLinkStatus } from '@/features/telegram-link/types';

const timeZone = 'America/Sao_Paulo';
const formatDate = (value: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone,
  }).format(new Date(value));
const formatTime = (value: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(new Date(value));

// Card follows the theme (light surface or #0D1220): focus rings and links switch with it.
const focusRing =
  'rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:focus-visible:ring-cyan-300 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#0D1220]';
// A link styled like the primary Button (FeitozaUI has no link button); 44px tall for touch.
const linkButton = `inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-sky-700 dark:bg-cyan-300 px-4 py-2 text-sm font-semibold text-white dark:text-slate-950 hover:bg-sky-800 dark:hover:bg-cyan-200 sm:w-auto ${focusRing}`;
const actionButton = 'min-h-11 w-full sm:w-auto';
const buttonRow = 'flex flex-col gap-2 sm:flex-row sm:flex-wrap';

type Action = (
  previous: TelegramLinkActionState,
  formData: FormData,
) => Promise<TelegramLinkActionState>;
type Focus = 'heading' | 'open' | 'cancel' | 'unlink' | null;

export function TelegramLinkPanel({ initialStatus }: { initialStatus: TelegramLinkStatus }) {
  const [status, setStatus] = useState(initialStatus);
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [pending, setPending] = useState<'create' | 'refresh' | 'unlink' | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState(initialTelegramLinkActionState);
  const [focus, setFocus] = useState<Focus>(null);
  const busy = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const openLink = useRef<HTMLAnchorElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const unlinkButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!focus) return;
    const target = {
      heading: heading.current,
      open: openLink.current,
      cancel: cancelButton.current,
      unlink: unlinkButton.current,
    }[focus];
    target?.focus();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- consume the one-shot focus request
    setFocus(null);
  }, [focus]);

  function run(kind: 'create' | 'refresh' | 'unlink', action: Action) {
    if (busy.current) return;
    busy.current = true;
    setPending(kind);
    setResult(initialTelegramLinkActionState);
    startTransition(async () => {
      try {
        const next = await action(initialTelegramLinkActionState, new FormData());
        // A refresh that finds no link yet must say so visibly, not only through the status region.
        setResult(
          kind === 'refresh' && next.status === 'success' && !next.linkStatus?.linked
            ? {
                ...next,
                message:
                  next.message ?? 'Ainda não vinculado. Toque em Iniciar no Telegram e atualize.',
              }
            : next,
        );
        if (next.status === 'success') {
          const wasLinked = status.linked;
          if (next.linkStatus) setStatus(next.linkStatus);
          const nowLinked = next.linkStatus?.linked ?? status.linked;
          if (kind === 'create') {
            if (next.link) {
              setLink(next.link);
              setFocus('open');
            }
          } else {
            if (nowLinked !== wasLinked || kind === 'unlink') {
              setLink(null);
              setConfirming(false);
              setFocus('heading');
            }
          }
        } else if (kind === 'unlink') {
          setConfirming(false);
          setFocus('unlink');
        }
      } catch {
        setResult({
          status: 'error',
          message: 'Não foi possível concluir. Tente novamente.',
        });
      } finally {
        busy.current = false;
        setPending(null);
      }
    });
  }

  const pendingText =
    pending === 'create'
      ? 'Gerando link…'
      : pending === 'refresh'
        ? 'Verificando o vínculo…'
        : pending === 'unlink'
          ? 'Desvinculando…'
          : '';
  const statusText =
    pendingText ||
    (result.status === 'success'
      ? (result.message ??
        (result.linkStatus?.linked ? 'Telegram vinculado.' : 'Telegram não vinculado.'))
      : '');

  return (
    <section aria-labelledby="telegram-heading" className="mt-8">
      <Card className="p-5 text-slate-900 dark:text-slate-100 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2
              id="telegram-heading"
              ref={heading}
              tabIndex={-1}
              className={`text-lg font-semibold ${focusRing}`}
            >
              Telegram
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Receba no Telegram as novas vagas dos seus perfis.
            </p>
          </div>
          {status.available && (
            <Badge variant={status.linked ? 'success' : 'warning'}>
              {status.linked && status.linkedAt
                ? `Vinculado desde ${formatDate(status.linkedAt)}`
                : status.linked
                  ? 'Vinculado'
                  : 'Não vinculado'}
            </Badge>
          )}
        </div>

        {!status.available ? (
          <Alert className="mt-4" variant="info" title="Telegram indisponível">
            O Telegram não está configurado neste ambiente.
          </Alert>
        ) : (
          <div className="mt-4 grid gap-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Só vagas criadas depois do vínculo são enviadas.
            </p>

            {!status.linked && (
              <div className="grid gap-3">
                {link ? (
                  <>
                    <p id="telegram-help" className="text-sm text-slate-600 dark:text-slate-300">
                      Toque em Abrir Telegram e depois em Iniciar. É um passo só, e o RolePilot não
                      envia nada antes disso.
                    </p>
                    <div>
                      <a
                        ref={openLink}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-describedby="telegram-help telegram-expiry"
                        className={linkButton}
                      >
                        Abrir Telegram
                        <span aria-hidden="true">↗</span>
                        <span className="sr-only">(abre em nova aba)</span>
                      </a>
                    </div>
                    <p id="telegram-expiry" className="text-sm text-slate-600 dark:text-slate-300">
                      Este link vale por {TELEGRAM_LINK_TTL_MINUTES} minutos e funciona uma vez.
                      Gerar um novo cancela o anterior.{' '}
                      <span className="font-semibold">
                        Válido até {formatTime(link.expiresAt)} (horário de Brasília).
                      </span>
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    Se você já tocou em Iniciar no Telegram, toque em Já iniciei, atualizar.
                  </p>
                )}
                <div className={buttonRow}>
                  {/* Always offered while unlinked: after returning from Telegram the page may have
                      reloaded and lost the link, and the person still needs to confirm. */}
                  <Button
                    type="button"
                    className={actionButton}
                    variant={link ? 'primary' : 'secondary'}
                    aria-disabled={pending !== null}
                    aria-busy={pending === 'refresh'}
                    onClick={() => run('refresh', refreshTelegramStatusAction)}
                  >
                    {pending === 'refresh' ? 'Verificando…' : 'Já iniciei, atualizar'}
                  </Button>
                  <Button
                    type="button"
                    className={actionButton}
                    variant={link ? 'secondary' : 'primary'}
                    aria-disabled={pending !== null}
                    aria-busy={pending === 'create'}
                    onClick={() => run('create', createTelegramLinkAction)}
                  >
                    {pending === 'create'
                      ? 'Gerando link…'
                      : link
                        ? 'Gerar novo link'
                        : 'Vincular Telegram'}
                  </Button>
                </div>
              </div>
            )}

            {status.linked && (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Você recebe aqui as vagas novas dos seus perfis.
              </p>
            )}
            {status.linked &&
              (confirming ? (
                <div
                  role="group"
                  aria-labelledby="telegram-confirm"
                  className="grid gap-3"
                  onKeyDown={(event) => {
                    if (event.key === 'Escape' && !pending) {
                      setConfirming(false);
                      setFocus('unlink');
                    }
                  }}
                >
                  <p id="telegram-confirm" className="text-sm font-semibold">
                    Parar de receber vagas no Telegram?
                  </p>
                  <div className={buttonRow}>
                    <Button
                      type="button"
                      className={actionButton}
                      aria-disabled={pending !== null}
                      aria-busy={pending === 'unlink'}
                      onClick={() => run('unlink', unlinkTelegramAction)}
                    >
                      {pending === 'unlink' ? 'Desvinculando…' : 'Sim, desvincular'}
                    </Button>
                    <Button
                      ref={cancelButton}
                      type="button"
                      className={actionButton}
                      variant="secondary"
                      aria-disabled={pending !== null}
                      onClick={() => {
                        if (pending) return;
                        setConfirming(false);
                        setFocus('unlink');
                      }}
                    >
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : (
                <div>
                  <Button
                    ref={unlinkButton}
                    type="button"
                    className={actionButton}
                    variant="secondary"
                    aria-disabled={pending !== null}
                    onClick={() => {
                      if (pending) return;
                      setConfirming(true);
                      // The safe choice gets focus first.
                      setFocus('cancel');
                    }}
                  >
                    Desvincular
                  </Button>
                </div>
              ))}
          </div>
        )}

        {/* Always mounted, so both the progress and the result are announced. */}
        <p role="status" aria-live="polite" className="mt-3 min-h-5 text-sm font-medium">
          {statusText}
        </p>
        {result.status === 'error' && (
          <Alert className="mt-2" variant="danger" role="alert">
            {result.message ?? 'Não foi possível concluir. Tente novamente.'}
          </Alert>
        )}
      </Card>
    </section>
  );
}
