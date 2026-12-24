import { layoutToMarkup, type TextRun } from '@/features/resume/pdf/layout';
import { RESUME_MAX_CHARS, RESUME_MIN_CHARS } from '@/features/resume/schema';
import { countUnreadableCharacters } from '@/features/resume/text/characters';

/** Limits for a résumé PDF read in the browser. The file is never uploaded. */
export const RESUME_PDF_MAX_BYTES = 5 * 1024 * 1024;
export const RESUME_PDF_MAX_PAGES = 20;
export const RESUME_PDF_MAX_MEGABYTES = RESUME_PDF_MAX_BYTES / 1024 / 1024;
/** pdf.js runs on the main thread here (no worker): give up instead of freezing the tab. */
export const RESUME_PDF_TIMEOUT_MS = 20_000;

export type PdfImportError =
  | 'too-large'
  | 'not-pdf'
  | 'protected'
  | 'unreadable'
  | 'no-text'
  | 'too-long'
  | 'timeout'
  | 'cancelled';

export const pdfImportMessages: Record<PdfImportError, { title: string; text: string }> = {
  'too-large': {
    title: 'Arquivo grande demais',
    text: `O arquivo passa de ${RESUME_PDF_MAX_MEGABYTES} MB. Exporte um PDF menor ou cole o texto no campo abaixo.`,
  },
  'not-pdf': {
    title: 'Arquivo inválido',
    text: 'Este arquivo não é um PDF. Escolha um PDF ou cole o texto no campo abaixo.',
  },
  protected: {
    title: 'PDF protegido por senha',
    text: 'Este PDF pede uma senha para abrir. Salve uma cópia sem senha e importe de novo, ou cole o texto no campo abaixo.',
  },
  unreadable: {
    title: 'PDF inválido ou corrompido',
    text: 'Não foi possível abrir este PDF. Exporte o arquivo de novo ou cole o texto no campo abaixo.',
  },
  'no-text': {
    title: 'PDF sem texto',
    text: 'Este PDF parece ser uma imagem (escaneado) e não tem texto selecionável. Ainda não reconhecemos texto dentro de imagens: cole o texto no campo abaixo.',
  },
  'too-long': {
    title: 'Texto longo demais',
    text: `O texto extraído passa de ${RESUME_MAX_CHARS.toLocaleString('pt-BR')} caracteres. Cole no campo abaixo só as experiências mais relevantes.`,
  },
  timeout: {
    title: 'Leitura interrompida',
    text: 'A leitura deste PDF demorou demais e foi interrompida. Tente de novo, use um arquivo menor ou cole o texto no campo abaixo.',
  },
  cancelled: { title: 'Importação cancelada', text: 'Nada mudou no seu currículo.' },
};

export type PdfImportResult =
  | {
      ok: true;
      text: string;
      /** Pages the file has; `pagesRead` is lower only above the page limit. */
      pages: number;
      pagesRead: number;
      /** Pages read that have no selectable text (usually images). */
      pagesWithoutText: number[];
      /** Characters whose font does not say what they are; they were left out of the text. */
      unreadableCharacters: number;
    }
  | { ok: false; error: PdfImportError };

/** What was left out of a reading that otherwise worked, in the person's words. */
export function incompleteReasons(result: Extract<PdfImportResult, { ok: true }>) {
  const { pages, pagesRead, pagesWithoutText: empty, unreadableCharacters: unreadable } = result;
  return [
    pagesRead < pages
      ? `O arquivo tem ${pages} páginas; só as ${pagesRead} primeiras foram lidas.`
      : null,
    empty.length
      ? `${empty.length === 1 ? 'A página' : 'As páginas'} ${empty.join(', ')} não ${empty.length === 1 ? 'tem' : 'têm'} texto selecionável (pode ser imagem).`
      : null,
    unreadable
      ? `${unreadable} ${unreadable === 1 ? 'caractere não pôde ser lido e ficou' : 'caracteres não puderam ser lidos e ficaram'} de fora.`
      : null,
  ].filter((reason): reason is string => reason !== null);
}

class PdfTimeoutError extends Error {}
class PdfCancelledError extends Error {}

/** Rejects when the deadline passes or the person cancels, whichever comes first. */
function interruptible<T>(work: Promise<T>, deadline: number, signal?: AbortSignal): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  const interruption = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new PdfTimeoutError()), Math.max(0, deadline - Date.now()));
    onAbort = () => reject(new PdfCancelledError());
    if (signal?.aborted) onAbort();
    else signal?.addEventListener('abort', onAbort, { once: true });
  });
  return Promise.race([work, interruption]).finally(() => {
    clearTimeout(timer);
    if (onAbort) signal?.removeEventListener('abort', onAbort);
  });
}

const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

/** Only what is needed from a pdf.js text item; marked-content items have no `str`. */
type PdfTextItem = { str?: string; transform?: number[]; width?: number };

function toRun(item: PdfTextItem): TextRun[] {
  if (!item.str || !item.transform) return [];
  const [, , c, d, x, y] = item.transform;
  return [{ text: item.str, x, y, width: item.width ?? 0, size: Math.hypot(c, d) || 1 }];
}

/**
 * Reads the text of a résumé PDF in the browser. `unpdf` (pdf.js without a worker) is loaded
 * only here, on demand, so it is not part of the page's initial JavaScript.
 */
export async function extractResumeText(
  file: File,
  options: { signal?: AbortSignal; onProgress?: (page: number, total: number) => void } = {},
): Promise<PdfImportResult> {
  const { signal, onProgress } = options;
  if (file.size > RESUME_PDF_MAX_BYTES) return { ok: false, error: 'too-large' };
  const deadline = Date.now() + RESUME_PDF_TIMEOUT_MS;
  let pdf: Awaited<ReturnType<typeof import('unpdf').getDocumentProxy>> | undefined;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!PDF_SIGNATURE.every((byte, index) => bytes[index] === byte))
      return { ok: false, error: 'not-pdf' };
    const { getDocumentProxy } = await interruptible(import('unpdf'), deadline, signal);
    // The pdf.js bundled in unpdf has no `eval` code path, so there is no `isEvalSupported` to set.
    pdf = await interruptible(
      getDocumentProxy(bytes, { maxImageSize: 16_777_216, isOffscreenCanvasSupported: false }),
      deadline,
      signal,
    );
    const pagesRead = Math.min(pdf.numPages, RESUME_PDF_MAX_PAGES);
    const pages: TextRun[][] = [];
    for (let number = 1; number <= pagesRead; number++) {
      onProgress?.(number, pagesRead);
      const page = await interruptible(pdf.getPage(number), deadline, signal);
      const { items } = await interruptible(page.getTextContent(), deadline, signal);
      pages.push((items as PdfTextItem[]).flatMap(toRun));
    }
    const text = layoutToMarkup(pages);
    if (text.replace(/\s/g, '').length < RESUME_MIN_CHARS) return { ok: false, error: 'no-text' };
    if (text.length > RESUME_MAX_CHARS) return { ok: false, error: 'too-long' };
    return {
      ok: true,
      text,
      pages: pdf.numPages,
      pagesRead,
      pagesWithoutText: pages.flatMap((runs, index) =>
        runs.some((run) => run.text.trim()) ? [] : [index + 1],
      ),
      unreadableCharacters: countUnreadableCharacters(
        pages
          .flat()
          // A private-use bullet is recognized, not lost.
          .map((run) => run.text.trim().replace(/^[\uF02D\uF076\uF0A7\uF0B7\uF0D8\uF0FC]/, ''))
          .join(''),
      ),
    };
  } catch (error) {
    if (error instanceof PdfCancelledError) return { ok: false, error: 'cancelled' };
    if (error instanceof PdfTimeoutError) return { ok: false, error: 'timeout' };
    const name = (error as { name?: unknown } | null)?.name;
    return { ok: false, error: name === 'PasswordException' ? 'protected' : 'unreadable' };
  } finally {
    await pdf?.loadingTask.destroy().catch(() => undefined);
  }
}
