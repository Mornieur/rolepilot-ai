'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { startTransition, useActionState, useEffect, useId, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { Alert, Button, Checkbox, Textarea } from '@/components/feitoza-ui';
import { saveResumeAction } from '@/features/resume/actions';
import { initialResumeActionState } from '@/features/resume/action-state';
import { ResumeImport } from '@/features/resume/components/resume-import';
import { unsupportedCharacters } from '@/features/resume/pdf/blocks';
import {
  RESUME_MAX_CHARS,
  resumeFormSchema,
  type ResumeFormValues,
  type ResumeSource,
} from '@/features/resume/schema';
import { PendingLabel } from '@/components/pending-label';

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
  /** The draft an import replaced, kept until the person saves, so the swap can be undone. */
  const [replaced, setReplaced] = useState<Pick<ResumeFormValues, 'content' | 'source'> | null>(
    null,
  );
  const [exporting, setExporting] = useState(false);
  const [imported, setImported] = useState(false);
  const [exportNotice, setExportNotice] = useState<Notice>(null);
  // `null` while a save is the latest event: the live region then reads the server result.
  const [announcement, setAnnouncement] = useState<string | null>('');
  const formHeadingId = useId();
  const exportHintId = useId();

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

  // A saved text is no longer an import waiting for review.
  const [seenState, setSeenState] = useState(state);
  if (seenState !== state) {
    setSeenState(state);
    if (state.status === 'success') {
      setReplaced(null);
      setImported(false);
    }
  }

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
    if (saving) return;
    setExportNotice(null);
    setAnnouncement(null);
    const data = new FormData();
    data.set('profileId', profileId);
    data.set('content', values.content);
    data.set('source', values.source);
    data.set('confirmed', String(values.confirmed));
    startTransition(() => formAction(data));
  });

  function acceptImport(text: string) {
    const draft = getValues('content');
    setReplaced(draft.trim() ? { content: draft, source: getValues('source') } : null);
    setValue('content', text, { shouldDirty: true, shouldValidate: true });
    setValue('source', 'pdf', { shouldDirty: true });
    setValue('confirmed', false);
    setImported(true);
    setAnnouncement('Texto importado para o editor. Revise e confirme antes de salvar.');
    setFocus('content');
  }

  function undoImport() {
    if (!replaced) return;
    setValue('content', replaced.content, { shouldDirty: true, shouldValidate: true });
    setValue('source', replaced.source, { shouldDirty: true });
    setValue('confirmed', false);
    setReplaced(null);
    setImported(false);
    setAnnouncement('Troca desfeita. O texto anterior voltou ao editor.');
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
      const omitted = unsupportedCharacters(confirmedContent);
      const text = `PDF gerado com a última versão salva.${
        omitted.length
          ? ` Estes caracteres não existem na fonte do PDF e ficaram de fora: ${omitted.join(' ')}`
          : ''
      }`;
      setExportNotice({ tone: 'success', text });
      setAnnouncement(text);
    } catch {
      setExportNotice({ tone: 'danger', text: 'Não foi possível gerar o PDF. Tente novamente.' });
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="grid gap-6">
      <ResumeImport
        hasDraft={() => getValues('content').trim().length > 0}
        announce={setAnnouncement}
        onAccept={acceptImport}
      />

      {/* One always-mounted polite region: inserted `status` nodes are not announced reliably. */}
      <div role="status" aria-live="polite" className="sr-only">
        {announcement ?? (state.status === 'success' && !isDirty ? state.message : '')}
      </div>

      <form onSubmit={onSubmit} noValidate className="grid gap-4" aria-labelledby={formHeadingId}>
        <h2 id={formHeadingId} className="text-lg font-semibold text-fg">
          Currículo de {profileName}
        </h2>
        <input type="hidden" {...register('source')} />
        {imported && (
          <Alert variant="info" title="Texto importado, ainda não salvo" {...visualOnly('info')}>
            <p>Revise e corrija abaixo. Seu currículo salvo só muda quando você salvar.</p>
            {replaced && (
              <Button type="button" variant="secondary" className="mt-3" onClick={undoImport}>
                Desfazer troca e recuperar o texto anterior
              </Button>
            )}
          </Alert>
        )}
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
          <Button type="submit" aria-disabled={saving}>
            <PendingLabel pending={saving} pendingText="Salvando currículo…">
              Salvar currículo
            </PendingLabel>
          </Button>
          <Button
            type="button"
            variant="secondary"
            aria-disabled={!confirmedContent || exporting}
            aria-describedby={exportHintId}
            onClick={() => void downloadPdf()}
          >
            <PendingLabel pending={exporting} pendingText="Gerando PDF…">
              Baixar PDF
            </PendingLabel>
          </Button>
          <span id={exportHintId} className="text-sm text-fg-muted">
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
