// Generates the small PDF fixtures used by the résumé tests (`node scripts/fixtures/generate-resume-pdfs.mjs`).
// - resume-text.pdf: selectable Portuguese text over two pages
// - resume-protected.pdf: the same kind of text behind a (fictional) password
// - resume-scanned.pdf: a page with drawn shapes only, like a scan without OCR
import { writeFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { Document, Page, Svg, Rect, Text, renderToBuffer } from '@react-pdf/renderer';

const out = new URL('../../e2e/fixtures/', import.meta.url);
const lines = [
  'Maria Fixture — Desenvolvedora Front-end',
  'São Paulo, Brasil · maria.fixture@rolepilot.test',
  'Experiência',
  'Ação Digital (2021–2026): liderança técnica em React, TypeScript e acessibilidade.',
  'Formação: Ciência da Computação, Universidade de São Paulo.',
  'Idiomas: português (nativo), inglês (avançado), espanhol (intermediário).',
];
const textPdf = h(
  Document,
  null,
  h(
    Page,
    { size: 'A4', style: { padding: 40, fontSize: 11 } },
    ...lines.map((line, i) => h(Text, { key: i }, line)),
  ),
  h(
    Page,
    { size: 'A4', style: { padding: 40, fontSize: 11 } },
    h(Text, null, 'Certificações: AWS Cloud Practitioner. Página final do currículo.'),
  ),
);
const scannedPdf = h(
  Document,
  null,
  h(
    Page,
    { size: 'A4' },
    h(
      Svg,
      { width: 400, height: 300 },
      h(Rect, { x: 20, y: 20, width: 360, height: 40, fill: '#333' }),
      h(Rect, { x: 20, y: 80, width: 300, height: 20, fill: '#777' }),
    ),
  ),
);
writeFileSync(new URL('resume-text.pdf', out), await renderToBuffer(textPdf));
writeFileSync(new URL('resume-scanned.pdf', out), await renderToBuffer(scannedPdf));
const protectedPdf = h(
  Document,
  { userPassword: 'segredo-ficticio' },
  h(Page, { size: 'A4' }, h(Text, null, 'Pessoa Fictícia: currículo protegido, só para testes.')),
);
writeFileSync(new URL('resume-protected.pdf', out), await renderToBuffer(protectedPdf));
writeFileSync(new URL('not-a-pdf.pdf', out), 'Isto é texto comum com extensão .pdf, não um PDF.\n');
console.log('fixtures written');
