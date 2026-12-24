// @vitest-environment node
import { Document, Page, renderToBuffer, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { extractResumeText } from './extract-text';
import { layoutToMarkup, type TextRun } from './layout';
import { ResumeDocument } from './resume-pdf';

// Every person, company and result below is fictional.
const s = StyleSheet.create({
  page: { padding: 40, fontFamily: 'Helvetica', fontSize: 10 },
  name: { fontSize: 20 },
  title: { fontSize: 13, fontFamily: 'Helvetica-Bold', marginTop: 10, marginBottom: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  item: { flexDirection: 'row' },
  mark: { width: 12 },
  grow: { flex: 1 },
});
const Item = ({ children, mark = '•' }: { children: ReactNode; mark?: string }) => (
  <View style={s.item}>
    <Text style={s.mark}>{mark}</Text>
    <Text style={s.grow}>{children}</Text>
  </View>
);
async function read(page: ReactNode) {
  const buffer = await renderToBuffer(
    <Document>
      <Page size="A4" style={s.page}>
        {page}
      </Page>
    </Document>,
  );
  const result = await extractResumeText(new File([new Uint8Array(buffer)], 'curriculo.pdf'));
  if (!result.ok) throw new Error(result.error);
  return result.text;
}
const long =
  'Liderou a migração de 14 aplicações para Next.js, com acessibilidade verificada em cada entrega, e reduziu o tempo de carregamento das páginas em 40% no primeiro semestre.';

describe('résumé layout', () => {
  it('reads one column: titles, wrapped items, dates beside the role, languages', async () => {
    const text = await read(
      <>
        <Text style={s.name}>Pessoa Fictícia da Conceição</Text>
        <Text>São Paulo · pessoa@exemplo.test</Text>
        <Text style={s.title}>Experiência</Text>
        {['Ação Digital', 'Coração Labs', 'Pão Tech', 'Maçã Sistemas', 'Órbita'].map((name, i) => (
          <View key={name}>
            <View style={s.row}>
              <Text>{name} — Engenheira Front-end</Text>
              <Text>{`${2015 + i} – ${2016 + i}`}</Text>
            </View>
            <Item>{long}</Item>
            <Item>Criou testes automatizados.</Item>
          </View>
        ))}
        <Text style={s.title}>Idiomas</Text>
        <Item>Português (nativo)</Item>
        <Item>Inglês (avançado)</Item>
      </>,
    );
    const lines = text.split('\n').filter(Boolean);
    expect(lines.slice(0, 5)).toEqual([
      'Pessoa Fictícia da Conceição',
      'São Paulo · pessoa@exemplo.test',
      '# Experiência',
      'Ação Digital — Engenheira Front-end 2015 – 2016',
      `- ${long}`,
    ]);
    expect(lines.filter((line) => line === `- ${long}`)).toHaveLength(5);
    expect(lines.slice(-3)).toEqual(['# Idiomas', '- Português (nativo)', '- Inglês (avançado)']);
  });

  it('reads two columns one at a time, below a full-width header', async () => {
    const text = await read(
      <>
        <Text style={s.name}>Pessoa Fictícia</Text>
        <Text>
          Engenheira de software com foco em interfaces acessíveis, sistemas de design e desempenho
          web em produtos digitais.
        </Text>
        <View style={{ flexDirection: 'row', gap: 24, marginTop: 8 }}>
          <View style={{ width: 130 }}>
            <Text style={s.title}>Habilidades</Text>
            {['React', 'TypeScript', 'Node.js', 'Acessibilidade'].map((skill) => (
              <Item key={skill}>{skill}</Item>
            ))}
            <Text style={s.title}>Idiomas</Text>
            <Text>Inglês avançado</Text>
          </View>
          <View style={s.grow}>
            <Text style={s.title}>Experiência</Text>
            <Text>Ação Digital — 2021 a 2024</Text>
            <Item>{long}</Item>
            <Item>Orientou 4 pessoas do time.</Item>
            <Text>Coração Labs — 2018 a 2021</Text>
            <Item>Criou uma biblioteca de componentes.</Item>
          </View>
        </View>
      </>,
    );
    expect(text.split('\n').filter(Boolean)).toEqual([
      'Pessoa Fictícia',
      'Engenheira de software com foco em interfaces acessíveis, sistemas de design e desempenho web em produtos digitais.',
      '# Habilidades',
      '- React',
      '- TypeScript',
      '- Node.js',
      '- Acessibilidade',
      '# Idiomas',
      'Inglês avançado',
      '# Experiência',
      'Ação Digital — 2021 a 2024',
      `- ${long}`,
      '- Orientou 4 pessoas do time.',
      'Coração Labs — 2018 a 2021',
      '- Criou uma biblioteca de componentes.',
    ]);
  });

  it('recognizes icon-font bullets and drops characters nobody can see', () => {
    const run = (text: string, x: number, y: number): TextRun => ({
      text,
      x,
      y,
      width: text.length * 5,
      size: 10,
    });
    const text = layoutToMarkup([
      [
        run('Experiência', 40, 700),
        run('\uF0B7', 40, 685),
        run('Criou telas\u200B', 58, 685),
        run('o', 58, 670),
        run('Item interno\u00AD', 76, 670),
        run('Página 1 de 2', 40, 30),
      ],
    ]);
    expect(text).toBe('# Experiência\n- Criou telas\n- Item interno');
  });
});

describe('export and import round trip', () => {
  // What the reported PDF showed: every line ended with an invisible character that became "?".
  const invisible = ['\u200B', '\u2028', '\uFEFF', '\u00AD', '\u2060', '\uF0B7'];
  const content = [
    'Pessoa Fictícia\u200B',
    'pessoa@exemplo.test\u2060',
    '# Experiência\uFEFF',
    'Ação Digital — Engenheira\u2028',
    '2021 – 2024\u200B',
    `- ${long}\u00AD`,
    '- Orientou 4 pessoas.\u200B',
    '# Formação',
    'Ciência da Computação\uF0B7',
  ].join('\n');

  it('prints no "?" for invisible characters and keeps titles, lists and order', async () => {
    const buffer = await renderToBuffer(<ResumeDocument title="Currículo" content={content} />);
    const result = await extractResumeText(new File([new Uint8Array(buffer)], 'exportado.pdf'));
    if (!result.ok) throw new Error(result.error);
    expect(result.text).not.toContain('?');
    for (const char of invisible) expect(result.text).not.toContain(char);
    expect(result.text.split('\n').filter(Boolean)).toEqual([
      'Currículo',
      'Pessoa Fictícia',
      'pessoa@exemplo.test',
      '# Experiência',
      'Ação Digital — Engenheira',
      '2021 – 2024',
      `- ${long}`,
      '- Orientou 4 pessoas.',
      '# Formação',
      'Ciência da Computação',
    ]);
  });
});
