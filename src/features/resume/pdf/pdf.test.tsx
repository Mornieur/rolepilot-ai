// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToBuffer } from '@react-pdf/renderer';
import { extractText, getDocumentProxy } from 'unpdf';
import { describe, expect, it } from 'vitest';

import { parseResumeBlocks, toWinAnsi } from './blocks';
import {
  extractResumeText,
  normalizeExtractedText,
  pdfImportMessages,
  RESUME_PDF_MAX_BYTES,
} from './extract-text';
import { ResumeDocument } from './resume-pdf';

const fixture = (name: string) =>
  new File([readFileSync(resolve(process.cwd(), 'e2e/fixtures', name))], name, {
    type: 'application/pdf',
  });

describe('résumé PDF import', () => {
  it('extracts Portuguese text from a PDF with selectable text', async () => {
    const result = await extractResumeText(fixture('resume-text.pdf'));
    expect(result).toMatchObject({ ok: true, pages: 2, truncatedPages: false });
    if (!result.ok) return;
    expect(result.text).toContain('São Paulo, Brasil');
    expect(result.text).toContain('Ação Digital (2021–2026)');
    expect(result.text).toContain('Certificações');
  });

  it('reports a scanned PDF without text instead of returning an empty résumé', async () => {
    await expect(extractResumeText(fixture('resume-scanned.pdf'))).resolves.toEqual({
      ok: false,
      error: 'no-text',
    });
  });

  it('rejects a file that is not a PDF, a corrupted PDF and an oversized file', async () => {
    await expect(extractResumeText(fixture('not-a-pdf.pdf'))).resolves.toEqual({
      ok: false,
      error: 'not-pdf',
    });
    const corrupted = new File(['%PDF-1.7\n garbage without objects'], 'broken.pdf');
    await expect(extractResumeText(corrupted)).resolves.toEqual({ ok: false, error: 'unreadable' });
    const huge = new File([new Uint8Array(RESUME_PDF_MAX_BYTES + 1)], 'huge.pdf');
    await expect(extractResumeText(huge)).resolves.toEqual({ ok: false, error: 'too-large' });
    expect(pdfImportMessages['no-text']).toMatch(/cole o texto/i);
  });

  it('normalizes extracted whitespace without losing paragraphs', () => {
    expect(normalizeExtractedText('A  b\r\n\r\n\r\n  C\u00a0d ')).toBe('A b\n\nC d');
    expect(normalizeExtractedText('Nome\u0000 Sobrenome\u0007\tReact')).toBe(
      'Nome Sobrenome React',
    );
  });
});

describe('résumé PDF export', () => {
  it('splits headings, bullets and paragraphs', () => {
    expect(parseResumeBlocks('# Experiência\nLinha 1\nlinha 2\n\n- Item\n• Outro')).toEqual([
      { kind: 'heading', text: 'Experiência' },
      { kind: 'paragraph', text: 'Linha 1 linha 2' },
      { kind: 'bullet', text: 'Item' },
      { kind: 'bullet', text: 'Outro' },
    ]);
  });

  it('keeps Portuguese letters and maps characters the PDF font cannot encode', () => {
    expect(toWinAnsi('Ação, São, coração — “ótimo” → ✓ 😀')).toBe(
      'Ação, São, coração — “ótimo” -> v ?',
    );
    expect(toWinAnsi('# Título\n- item\tfim')).toBe('# Título\n- item\tfim');
  });

  it('renders long Portuguese content over several pages and reads back the same text', async () => {
    const paragraph =
      'Atuação em acessibilidade, migração de sistemas legados e liderança técnica na região de São Paulo.';
    const content = [
      '# Experiência',
      ...Array.from({ length: 120 }, (_, index) => `- Projeto ${index + 1}: ${paragraph}`),
      '',
      '# Formação',
      'Graduação em Ciência da Computação — conclusão em 2018.',
    ].join('\n');
    const buffer = await renderToBuffer(
      <ResumeDocument title="Currículo — Perfil Ação" content={content} />,
    );
    expect(buffer.subarray(0, 5).toString()).toBe('%PDF-');
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const { totalPages, text } = await extractText(pdf, { mergePages: true });
    expect(totalPages).toBeGreaterThanOrEqual(3);
    expect(text).toContain('Currículo — Perfil Ação');
    expect(text).toContain('Projeto 120: Atuação em acessibilidade');
    expect(text).toContain('Graduação em Ciência da Computação');
    // Markup is rendered, not printed: no raw "#" or "- " markers and no replacement marks.
    expect(text).not.toMatch(/(^|\n)#|\?- |\?\?/);
    expect(text).toContain(`Página ${totalPages} de ${totalPages}`);
  });
});
