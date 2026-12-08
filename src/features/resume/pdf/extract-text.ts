import { RESUME_MAX_CHARS, RESUME_MIN_CHARS } from '@/features/resume/schema';

/** Limits for a résumé PDF read in the browser. The file is never uploaded. */
export const RESUME_PDF_MAX_BYTES = 5 * 1024 * 1024;
export const RESUME_PDF_MAX_PAGES = 20;
export const RESUME_PDF_MAX_MEGABYTES = RESUME_PDF_MAX_BYTES / 1024 / 1024;
/** pdf.js runs on the main thread here (no worker): give up instead of freezing the tab. */
export const RESUME_PDF_TIMEOUT_MS = 20_000;

export type PdfImportError =
  'too-large' | 'not-pdf' | 'unreadable' | 'no-text' | 'too-long' | 'timeout';

export const pdfImportMessages: Record<PdfImportError, string> = {
  'too-large': `O arquivo passa de ${RESUME_PDF_MAX_MEGABYTES} MB. Exporte um PDF menor ou cole o texto no campo abaixo.`,
  'not-pdf': 'Este arquivo não é um PDF. Escolha um PDF ou cole o texto no campo abaixo.',
  unreadable:
    'Não foi possível ler este PDF. Ele pode estar corrompido ou protegido por senha. Cole o texto no campo abaixo.',
  'no-text':
    'Este PDF parece ser uma imagem (escaneado) e não tem texto selecionável. Ainda não reconhecemos texto dentro de imagens: cole o texto no campo abaixo.',
  'too-long': `O texto extraído passa de ${RESUME_MAX_CHARS.toLocaleString('pt-BR')} caracteres. Cole no campo abaixo só as experiências mais relevantes.`,
  timeout:
    'A leitura deste PDF demorou demais e foi interrompida. Tente um arquivo menor ou cole o texto no campo abaixo.',
};

class PdfTimeoutError extends Error {}

function withTimeout<T>(work: Promise<T>, ms = RESUME_PDF_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new PdfTimeoutError()), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

export type PdfImportResult =
  | { ok: true; text: string; pages: number; truncatedPages: boolean }
  | { ok: false; error: PdfImportError };

const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

/** NUL and other control characters (tab and line breaks excepted) that Postgres or a résumé reject. */
export const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Joins the words pdf.js returns per line and keeps paragraph breaks readable. */
export function normalizeExtractedText(text: string) {
  return text
    .replace(CONTROL_CHARACTERS, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Reads the text of a résumé PDF in the browser. `unpdf` (pdf.js without a worker) is loaded
 * only here, on demand, so it is not part of the page's initial JavaScript.
 */
export async function extractResumeText(file: File): Promise<PdfImportResult> {
  if (file.size > RESUME_PDF_MAX_BYTES) return { ok: false, error: 'too-large' };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!PDF_SIGNATURE.every((byte, index) => bytes[index] === byte))
    return { ok: false, error: 'not-pdf' };

  const { extractText, getDocumentProxy } = await import('unpdf');
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | undefined;
  try {
    // The pdf.js bundled in unpdf has no `eval` code path, so there is no `isEvalSupported` to set.
    pdf = await withTimeout(
      getDocumentProxy(bytes, { maxImageSize: 16_777_216, isOffscreenCanvasSupported: false }),
    );
    const pages = Array.from(
      { length: Math.min(pdf.numPages, RESUME_PDF_MAX_PAGES) },
      (_, index) => index + 1,
    );
    const { text } = await withTimeout(extractText(pdf, { mergePages: true, pages }));
    const normalized = normalizeExtractedText(text);
    if (normalized.replace(/\s/g, '').length < RESUME_MIN_CHARS)
      return { ok: false, error: 'no-text' };
    if (normalized.length > RESUME_MAX_CHARS) return { ok: false, error: 'too-long' };
    return {
      ok: true,
      text: normalized,
      pages: pages.length,
      truncatedPages: pdf.numPages > RESUME_PDF_MAX_PAGES,
    };
  } catch (error) {
    return { ok: false, error: error instanceof PdfTimeoutError ? 'timeout' : 'unreadable' };
  } finally {
    await pdf?.loadingTask.destroy().catch(() => undefined);
  }
}
