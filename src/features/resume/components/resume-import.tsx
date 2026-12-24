'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { Alert, Button } from '@/components/feitoza-ui';
import { PendingLabel } from '@/components/pending-label';
import {
  extractResumeText,
  incompleteReasons,
  pdfImportMessages,
  RESUME_PDF_MAX_MEGABYTES,
  RESUME_PDF_MAX_PAGES,
  type PdfImportError,
  type PdfImportResult,
} from '@/features/resume/pdf/extract-text';
import { RESUME_MAX_CHARS } from '@/features/resume/schema';

type ReadResult = Extract<PdfImportResult, { ok: true }>;
type ImportState =
  | { step: 'idle'; note?: string }
  | { step: 'reading'; file: File; page: number; total: number }
  | { step: 'failed'; file: File; error: PdfImportError }
  | { step: 'preview'; file: File; result: ReadResult; confirming: boolean };

const fileSize = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('pt-BR')} KB`;
const pageCount = (pages: number) => `${pages} ${pages === 1 ? 'página' : 'páginas'}`;

/**
 * Reads one PDF and shows the extracted text before anything changes. The editor's draft is only
 * replaced through `onAccept`, after an explicit choice; the saved résumé is never touched here.
 */
export function ResumeImport({
  hasDraft,
  announce,
  onAccept,
}: {
  /** The editor has text that accepting the import would replace. */
  hasDraft: () => boolean;
  announce: (message: string) => void;
  onAccept: (text: string) => void;
}) {
  const [state, setState] = useState<ImportState>({ step: 'idle' });
  const input = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLHeadingElement>(null);
  const confirmation = useRef<HTMLParagraphElement>(null);
  const controller = useRef<AbortController | null>(null);
  const id = useId();

  useEffect(() => () => controller.current?.abort(), []);
  const confirming = state.step === 'preview' && state.confirming;
  useEffect(() => {
    if (state.step === 'preview') (confirming ? confirmation : preview).current?.focus();
  }, [state.step, confirming]);

  async function read(file: File) {
    // A new file replaces the reading in progress; only the latest one may update the screen.
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setState({ step: 'reading', file, page: 0, total: 0 });
    announce(`Lendo ${file.name}…`);
    const result = await extractResumeText(file, {
      signal: current.signal,
      onProgress: (page, total) => {
        if (controller.current === current) setState({ step: 'reading', file, page, total });
      },
    });
    if (controller.current !== current) return;
    controller.current = null;
    if (result.ok) {
      setState({ step: 'preview', file, result, confirming: false });
      announce(
        `Leitura concluída: ${pageCount(result.pages)}. Confira a prévia antes de usar o texto.`,
      );
    } else {
      setState({ step: 'failed', file, error: result.error });
      announce('');
    }
  }

  function discard(note: string) {
    controller.current?.abort();
    controller.current = null;
    setState({ step: 'idle', note });
    announce(note);
    input.current?.focus();
  }

  function accept(text: string) {
    setState({ step: 'idle' });
    onAccept(text);
  }

  const file = state.step === 'idle' ? null : state.file;
  const missing = state.step === 'preview' ? incompleteReasons(state.result) : [];

  return (
    <section aria-labelledby={`${id}-heading`} className="grid gap-3">
      <h2 id={`${id}-heading`} className="text-lg font-semibold text-fg">
        Importar de um PDF (opcional)
      </h2>
      <div id={`${id}-limits`} className="grid gap-2 text-sm text-fg-muted">
        <ul className="list-disc pl-5">
          <li>Um PDF por vez, com texto selecionável</li>
          <li>
            Até {RESUME_PDF_MAX_MEGABYTES} MB, {RESUME_PDF_MAX_PAGES} páginas e{' '}
            {RESUME_MAX_CHARS.toLocaleString('pt-BR')} caracteres
          </li>
        </ul>
        <p>
          O arquivo é lido no seu navegador; não é enviado nem guardado. Você vê o texto antes de
          usar.
        </p>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        {/* Visually hidden (not display:none) so the real input stays keyboard accessible.
            Not `disabled` while reading: choosing another file replaces the current reading. */}
        <input
          id={`${id}-file`}
          ref={input}
          type="file"
          accept="application/pdf,.pdf"
          aria-label="Selecionar PDF"
          aria-busy={state.step === 'reading'}
          aria-describedby={`${id}-limits ${id}-name${state.step === 'failed' ? ` ${id}-error` : ''}`}
          onChange={(event) => {
            const selected = event.currentTarget.files?.[0];
            // Cleared so choosing the same file again still fires a change.
            event.currentTarget.value = '';
            if (selected) void read(selected);
          }}
          className="peer sr-only"
        />
        <label
          htmlFor={`${id}-file`}
          className="inline-flex min-h-10 cursor-pointer items-center rounded-md border border-line-strong bg-surface-sunken px-3 py-1.5 text-sm font-medium text-fg hover:bg-secondary-hover peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-focus peer-focus-visible:ring-offset-2"
        >
          {file ? 'Trocar arquivo' : 'Selecionar PDF'}
        </label>
        <span
          id={`${id}-name`}
          className="min-w-0 max-w-full text-sm text-fg-muted [overflow-wrap:anywhere]"
        >
          {file
            ? `${file.name} · ${fileSize(file.size)}${
                state.step === 'preview' ? ` · ${pageCount(state.result.pages)}` : ''
              }`
            : 'Nenhum arquivo selecionado'}
        </span>
      </div>

      {state.step === 'idle' && state.note && <p className="text-sm text-fg-muted">{state.note}</p>}

      {state.step === 'reading' && (
        <div className="flex flex-wrap items-center gap-3 text-sm text-fg">
          <PendingLabel
            pending
            pendingText={
              state.total ? `Lendo página ${state.page} de ${state.total}…` : 'Abrindo o PDF…'
            }
          >
            {null}
          </PendingLabel>
          <Button
            type="button"
            variant="secondary"
            onClick={() => discard('Importação cancelada. Nada mudou no seu currículo.')}
          >
            Cancelar
          </Button>
        </div>
      )}

      {state.step === 'failed' && (
        <Alert
          id={`${id}-error`}
          variant="danger"
          role="alert"
          title={pdfImportMessages[state.error].title}
        >
          <p>{pdfImportMessages[state.error].text} Seu texto atual continua como estava.</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button type="button" variant="secondary" onClick={() => void read(state.file)}>
              Tentar de novo
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => discard('Importação cancelada. Nada mudou no seu currículo.')}
            >
              Cancelar importação
            </Button>
          </div>
        </Alert>
      )}

      {state.step === 'preview' && (
        <div
          role="group"
          aria-labelledby={`${id}-preview`}
          className="grid gap-3 rounded-md border border-line p-4"
        >
          <h3 id={`${id}-preview`} ref={preview} tabIndex={-1} className="font-semibold text-fg">
            Prévia do texto importado
          </h3>
          {missing.length > 0 && (
            <Alert variant="warning" title="Leitura incompleta" role="note" aria-live="off">
              <ul className="list-disc pl-5">
                {missing.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
              <p className="mt-2">Complete o que faltar no editor antes de salvar.</p>
            </Alert>
          )}
          <p className="text-sm text-fg-muted">
            {state.result.text.length.toLocaleString('pt-BR')} caracteres. Confira a ordem, os
            títulos (#) e os itens (-). Você corrige no editor no próximo passo.
          </p>
          <pre
            tabIndex={0}
            aria-label="Texto lido do PDF"
            className="max-h-96 overflow-auto rounded-md bg-surface-sunken p-3 font-sans text-sm whitespace-pre-wrap text-fg [overflow-wrap:anywhere]"
          >
            {state.result.text}
          </pre>
          {confirming ? (
            <>
              <p ref={confirmation} tabIndex={-1} className="text-sm font-medium text-fg">
                Substituir o texto que está no editor? O currículo salvo só muda quando você salvar,
                e dá para desfazer a troca.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button type="button" onClick={() => accept(state.result.text)}>
                  Substituir texto do editor
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setState({ ...state, confirming: false })}
                >
                  Voltar à prévia
                </Button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                onClick={() =>
                  hasDraft() ? setState({ ...state, confirming: true }) : accept(state.result.text)
                }
              >
                Usar este texto
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => discard('Prévia descartada. Nada mudou no seu currículo.')}
              >
                Descartar
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
