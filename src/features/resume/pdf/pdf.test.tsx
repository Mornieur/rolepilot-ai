// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToBuffer } from '@react-pdf/renderer';
import { extractText, getDocumentProxy } from 'unpdf';
import { describe, expect, it } from 'vitest';

import { layoutResume, parseResumeBlocks, toWinAnsi, unsupportedCharacters } from './blocks';
import {
  extractResumeText,
  incompleteReasons,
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
    expect(result).toMatchObject({ ok: true, pages: 2, pagesRead: 2, pagesWithoutText: [] });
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
    expect(pdfImportMessages['no-text'].text).toMatch(/cole o texto/i);
  });

  it('tells a password-protected PDF from a corrupted one', async () => {
    await expect(extractResumeText(fixture('resume-protected.pdf'))).resolves.toEqual({
      ok: false,
      error: 'protected',
    });
  });

  it('reports page progress and stops when the person cancels', async () => {
    const seen: string[] = [];
    await extractResumeText(fixture('resume-text.pdf'), {
      onProgress: (page, total) => seen.push(`${page}/${total}`),
    });
    expect(seen).toEqual(['1/2', '2/2']);

    const controller = new AbortController();
    await expect(
      extractResumeText(fixture('resume-text.pdf'), {
        signal: controller.signal,
        onProgress: () => controller.abort(),
      }),
    ).resolves.toEqual({ ok: false, error: 'cancelled' });
  });

  it('explains what an incomplete reading left out', () => {
    const whole = { ok: true, text: 'x', pages: 2, pagesRead: 2 } as const;
    expect(incompleteReasons({ ...whole, pagesWithoutText: [], unreadableCharacters: 0 })).toEqual(
      [],
    );
    const reasons = incompleteReasons({
      ...whole,
      pages: 25,
      pagesRead: 20,
      pagesWithoutText: [3],
      unreadableCharacters: 2,
    });
    expect(reasons.join(' ')).toMatch(/25 páginas.*A página 3 não tem.*2 caracteres/);
  });
});

describe('résumé PDF export', () => {
  it('splits headings, bullets and paragraphs', () => {
    expect(parseResumeBlocks('# Experiência\nLinha 1\nlinha 2\n\n- Item\n• Outro')).toEqual([
      { kind: 'heading', text: 'Experiência' },
      { kind: 'paragraph', text: 'Linha 1\nlinha 2' },
      { kind: 'bullet', text: 'Item' },
      { kind: 'bullet', text: 'Outro' },
    ]);
  });

  it('keeps Portuguese letters and maps characters the PDF font cannot encode', () => {
    expect(toWinAnsi('Ação, São, coração — “ótimo” → ✓ 😀')).toBe(
      'Ação, São, coração — “ótimo” -> v ',
    );
    expect(unsupportedCharacters('Ação 😀 → 😀 日')).toEqual(['😀', '日']);
    expect(toWinAnsi('𝗥𝗲𝗮𝗰𝘁 ő ﬁm')).toBe('React o fim');
    expect(toWinAnsi('# Título\n- item\tfim')).toBe('# Título\n- item\tfim');
  });

  it('opens with the name, not the job, and sets jobs, dates and skill labels apart', async () => {
    const content = [
      'Pessoa Fictícia',
      'pessoa@exemplo.test',
      '',
      '# Experiência',
      'Desenvolvedora, Alfa',
      'Atuo em produtos financeiros.',
      '07/2024 – atual',
      '- Criou telas.',
      '',
      '# Competências',
      'Frontend: React, TypeScript',
      'Curso da IA: como usar no dia a dia',
    ].join('\n');
    expect(layoutResume(content)).toEqual({
      name: 'Pessoa Fictícia',
      contact: ['pessoa@exemplo.test'],
      nodes: [
        { kind: 'heading', text: 'Experiência' },
        {
          kind: 'entry',
          title: 'Desenvolvedora, Alfa',
          dates: '07/2024 – atual',
          lines: ['Atuo em produtos financeiros.'],
        },
        { kind: 'bullet', text: 'Criou telas.' },
        { kind: 'heading', text: 'Competências' },
        { kind: 'labelled', label: 'Frontend', text: 'React, TypeScript' },
        { kind: 'paragraph', text: 'Curso da IA: como usar no dia a dia' },
      ],
    });
    const buffer = await renderToBuffer(
      <ResumeDocument title="Currículo — Vaga X" content={content} />,
    );
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const { text } = await extractText(pdf, { mergePages: true });
    expect(text.trim().startsWith('Pessoa Fictícia')).toBe(true);
    expect(text).not.toContain('Vaga X');
    for (const line of content.split('\n').map((l) => l.replace(/^[#-] /, '')))
      expect(text).toContain(line);
  });

  it('keeps every line, and does not turn a paragraph before items into a job title', () => {
    const summary = 'Atuo com produtos digitais há mais de quatro anos, da ideia à produção.';
    const { name, contact, nodes } = layoutResume(
      [
        'Pessoa Fictícia',
        '',
        'pessoa@exemplo.test',
        '',
        '# Resumo',
        summary,
        '- Destaque.',
        '',
        '# Competências',
        'Frontend: React, Vue',
        '- Git',
        '',
        '# Experiência',
        'Dev, Alfa',
        '01/2020 – 12/2021',
        '03/2023 – atual',
        '- Criou telas.',
      ].join('\n'),
    );
    expect({ name, contact }).toEqual({
      name: 'Pessoa Fictícia',
      contact: ['pessoa@exemplo.test'],
    });
    expect(nodes).toContainEqual({ kind: 'paragraph', text: summary });
    expect(nodes).toContainEqual({ kind: 'labelled', label: 'Frontend', text: 'React, Vue' });
    expect(nodes).toContainEqual({
      kind: 'entry',
      title: 'Dev, Alfa',
      dates: '01/2020 – 12/2021',
      lines: ['03/2023 – atual'],
    });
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
    expect(text).not.toMatch(/(^|\n)#|\?/);
    expect(text).toContain(`Página ${totalPages} de ${totalPages}`);
  });
});
