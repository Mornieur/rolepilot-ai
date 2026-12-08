'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { startTransition, useActionState, useEffect, useId, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { Alert, Button, Checkbox, Textarea } from '@/components/feitoza-ui';
import { saveResumeAction } from '@/features/resume/actions';
import { initialResumeActionState } from '@/features/resume/action-state';
import {
  extractResumeText,
  pdfImportMessages,
  RESUME_PDF_MAX_MEGABYTES,
  RESUME_PDF_MAX_PAGES,
} from '@/features/resume/pdf/extract-text';
import {
  RESUME_MAX_CHARS,
  resumeFormSchema,
  type ResumeFormValues,
  type ResumeSource,
} from '@/features/resume/schema';

type SavedResume = { content: string; source: ResumeSource; updatedAt: string } | null;
type Notice = { tone: 'info' | 'danger' | 'success'; text: string } | null;

/**
 * FeitozaUI's Alert defaults to a polite `status` region. Errors stay assertive alerts; other
 * notices are visual only, because the editor announces them through one persistent region.
 */
const visualOnly = (tone: 'info' | 'danger' | 'success') =>
  tone === 'danger' ? { role: 'alert' } : { role: 'note', 'aria-live': 'off' as const };

const fileSlug = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'perfil';

export function ResumeEditor({
  profileId,
  profileName,
  saved,
}: {
  profileId: string;
  profileName: string;
  saved: SavedResume;
}) {
  const [state, formAction, saving] = useActionState(saveResumeAction, initialResumeActionState);
  const [importing, setImporting] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [importNotice, setImportNotice] = useState<Notice>(null);
  const [exportNotice, setExportNotice] = useState<Notice>(null);
  // `null` while a save is the latest event: the live region then reads the server result.
  const [announcement, setAnnouncement] = useState<string | null>('');
  const fileInputId = useId();
  const formHeadingId = useId();
  const exportHintId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = saving || importing;

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    setFocus,
    reset,
    getValues,
    control,
    formState: { errors, isDirty },
  } = useForm<ResumeFormValues>({
    resolver: zodResolver(resumeFormSchema),
    defaultValues: {
      content: saved?.content ?? '',
      source: saved?.source ?? 'pasted',
      confirmed: false,
    },
    mode: 'onTouched',
  });

  // The PDF export only uses text the person confirmed and the server stored.
  const confirmedContent = state.status === 'success' ? state.content : saved?.content;
  const length = useWatch({ control, name: 'content' })?.length ?? 0;

  useEffect(() => {
    if (state.status === 'success' && state.content !== undefined) {
      reset({ content: state.content, source: getValues('source'), confirmed: false });
    }
    if (state.status === 'error' && state.fieldErrors) {
      let focused = false;
      for (const field of ['content', 'confirmed'] as const) {
        const message = state.fieldErrors[field]?.[0];
        if (!message) continue;
        setError(field, { type: 'server', message }, { shouldFocus: !focused });
        focused = true;
      }
    }
    // React only to a new server result; the form helpers are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const onSubmit = handleSubmit((values) => {
    if (busy) return;
    setExportNotice(null);
    setAnnouncement(null);
    const data = new FormData();
    data.set('profileId', profileId);
    data.set('content', values.content);
    data.set('source', values.source);
    data.set('confirmed', String(values.confirmed));
    startTransition(() => formAction(data));
  });

  async function importPdf(file: File | undefined) {
    if (!file || importing) return;
    setImporting(true);
    setImportNotice({ tone: 'info', text: 'Lendo o PDF no seu navegador…' });
    setAnnouncement('Lendo o PDF no seu navegador…');
    const result = await extractResumeText(file);
    setImporting(false);
    if (fileInput.current) fileInput.current.value = '';
    if (!result.ok) {
      // The alert is assertive and the file input (still focused) points to it.
      setImportNotice({ tone: 'danger', text: pdfImportMessages[result.error] });
      setAnnouncement('');
      return;
    }
    const replaced = getValues('content').trim().length > 0;
    setValue('content', result.text, { shouldDirty: true, shouldValidate: true });
    setValue('source', 'pdf', { shouldDirty: true });
    setValue('confirmed', false);
    const text = `Texto importado de ${file.name}, ${result.pages} ${
      result.pages === 1 ? 'página' : 'páginas'
    }${result.truncatedPages ? ` (apenas as ${RESUME_PDF_MAX_PAGES} primeiras)` : ''}${
      replaced ? '; ele substituiu o texto anterior do campo' : ''
    }. Revise e corrija antes de salvar e marque a confirmação de novo. O arquivo não foi enviado.`;
    setImportNotice({ tone: 'success', text });
    setAnnouncement(text);
    setFocus('content');
  }

  async function downloadPdf() {
    if (!confirmedContent || exporting) return;
    setExporting(true);
    setExportNotice(null);
    try {
      const { renderResumePdf } = await import('@/features/resume/pdf/resume-pdf');
      const blob = await renderResumePdf({
        title: `Currículo — ${profileName}`,
        content: confirmedContent,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `curriculo-${fileSlug(profileName)}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1_000);
      setExportNotice({ tone: 'success', text: 'PDF gerado com a última versão salva.' });
      setAnnouncement('PDF gerado com a última versão salva.');
    } catch {
      setExportNotice({ tone: 'danger', text: 'Não foi possível gerar o PDF. Tente novamente.' });
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="grid gap-6">
      <section aria-labelledby="resume-import-heading" className="grid gap-2">
        <h2
          id="resume-import-heading"
          className="text-lg font-semibold text-slate-900 dark:text-slate-100"
        >
          Importar de um PDF (opcional)
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          O PDF é lido no seu navegador e não é enviado nem guardado. Precisa ter texto selecionável
          (até {RESUME_PDF_MAX_MEGABYTES} MB e {RESUME_PDF_MAX_PAGES} páginas); PDFs escaneados não
          são lidos. O texto importado substitui o que estiver no campo.
        </p>
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          {/* Visually hidden (not display:none) so the real input stays keyboard accessible.
              Not `disabled` while reading: a disabled element drops keyboard focus to <body>. */}
          <input
            id={fileInputId}
            ref={fileInput}
            type="file"
            accept="application/pdf,.pdf"
            aria-busy={importing}
            aria-describedby={
              importNotice ? `${fileInputId}-name ${fileInputId}-notice` : `${fileInputId}-name`
            }
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              if (file) setFileName(file.name);
              void importPdf(file);
            }}
            className="peer sr-only"
          />
          <label
            htmlFor={fileInputId}
            className="inline-flex cursor-pointer items-center rounded-md border border-slate-300 bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-900 hover:bg-slate-200 peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-sky-500 peer-focus-visible:ring-offset-2 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            Selecionar PDF
          </label>
          <span
            id={`${fileInputId}-name`}
            role="status"
            className="min-w-0 max-w-full break-all text-sm text-slate-700 dark:text-slate-300"
          >
            {fileName ?? 'Nenhum arquivo selecionado'}
          </span>
        </div>
        {importNotice && (
          <Alert
            id={`${fileInputId}-notice`}
            variant={importNotice.tone}
            title={
              importNotice.tone === 'danger'
                ? 'PDF não importado'
                : importNotice.tone === 'success'
                  ? 'Texto importado'
                  : 'Lendo o PDF'
            }
            {...visualOnly(importNotice.tone)}
          >
            {importNotice.text}
          </Alert>
        )}
      </section>

      {/* One always-mounted polite region: inserted `status` nodes are not announced reliably. */}
      <div role="status" aria-live="polite" className="sr-only">
        {announcement ?? (state.status === 'success' && !isDirty ? state.message : '')}
      </div>

      <form onSubmit={onSubmit} noValidate className="grid gap-4" aria-labelledby={formHeadingId}>
        <h2 id={formHeadingId} className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Currículo de {profileName}
        </h2>
        <input type="hidden" {...register('source')} />
        <Textarea
          id="resume-content"
          label="Texto do currículo"
          helperText={`Cole ou revise o texto. Use "# " para títulos e "- " para itens. ${length.toLocaleString('pt-BR')}/${RESUME_MAX_CHARS.toLocaleString('pt-BR')} caracteres.`}
          errorMessage={errors.content?.message}
          invalid={Boolean(errors.content)}
          rows={18}
          fullWidth
          resize="vertical"
          required
          {...register('content')}
        />
        <Checkbox
          id="resume-confirmed"
          label="Revisei o texto e confirmo que ele representa meu currículo."
          helperText="Obrigatório para salvar. Nada é salvo sem esta confirmação."
          errorMessage={errors.confirmed?.message}
          invalid={Boolean(errors.confirmed)}
          {...register('confirmed')}
        />
        <div className="flex flex-wrap items-center gap-3">
          {/* aria-disabled keeps focus on the button while the request runs. */}
          <Button type="submit" aria-disabled={busy}>
            {saving ? 'Salvando currículo…' : 'Salvar currículo'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            aria-disabled={!confirmedContent || exporting}
            aria-describedby={exportHintId}
            onClick={() => void downloadPdf()}
          >
            {exporting ? 'Gerando PDF…' : 'Baixar PDF'}
          </Button>
          <span id={exportHintId} className="text-sm text-slate-600 dark:text-slate-300">
            {!confirmedContent
              ? 'Salve o currículo para poder baixar o PDF.'
              : isDirty
                ? 'O PDF usa a última versão salva, sem as alterações em andamento.'
                : 'O PDF usa a última versão salva.'}
          </span>
        </div>
        {/* Field errors are shown (and focused) on the fields; the summary covers the rest. */}
        {state.status === 'error' && state.message && !state.fieldErrors && (
          <Alert variant="danger" title="Currículo não salvo" role="alert">
            {state.message}
          </Alert>
        )}
        {state.status === 'success' && !isDirty && (
          <Alert variant="success" title="Currículo salvo" {...visualOnly('success')}>
            {state.message}
          </Alert>
        )}
        {exportNotice && (
          <Alert
            variant={exportNotice.tone}
            title={exportNotice.tone === 'danger' ? 'PDF não gerado' : 'PDF gerado'}
            {...visualOnly(exportNotice.tone)}
          >
            {exportNotice.text}
          </Alert>
        )}
      </form>
    </div>
  );
}
