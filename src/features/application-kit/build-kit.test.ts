// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { buildApplicationKit, KitSelectionError } from './build-kit';
import { isPersonalQuestion, parseKitQuestions } from './questions';
import { parseResumeStructure } from './resume-structure';
import { kitSelectionSchema, type KitSelection } from './schema';

const resume = `Maria Souza
São Paulo · maria@exemplo.test

# Resumo
Engenheira frontend com 8 anos de experiência.

# Experiência
Ação Digital — Engenheira Frontend Sênior (2021–2024)
- Reduziu o tempo de carregamento em 40% migrando para Next.js.
- Liderou 4 pessoas no time de design system.
Coração Labs — Desenvolvedora (2018–2021)
- Criou biblioteca de componentes em TypeScript.
- Aumentou a cobertura de testes para 85%.

# Formação
Ciência da Computação — USP (2014–2018)`;

const job = {
  title: 'Frontend Engineer Sênior',
  company: 'Acme',
  description:
    'Buscamos pessoa com experiência sólida em React e Next.js.\nDiferencial: design system e testes automatizados.',
};
const structure = parseResumeStructure(resume);
const questions = parseKitQuestions('');
const empty: KitSelection = { requirements: [], sections: [], answers: [] };
const build = (selection: Partial<KitSelection>) =>
  buildApplicationKit({ structure, questions, job, selection: { ...empty, ...selection } });

/** Every line a kit shows must be a résumé line, a heading, a job quote or a fixed template. */
function strip(line: string) {
  return line.replace(/^#\s+|^-\s+/, '').trim();
}
const resumeLines = new Set(resume.split('\n').map(strip).filter(Boolean));

describe('résumé structure', () => {
  it('gives stable ids and keeps the header out of the units', () => {
    expect(structure.header).toEqual(['Maria Souza', 'São Paulo · maria@exemplo.test']);
    expect(structure.sections.map((s) => [s.id, s.heading, s.blocks.map((b) => b.id)])).toEqual([
      ['S1', 'Resumo', ['B1']],
      ['S2', 'Experiência', ['B2', 'B3']],
      ['S3', 'Formação', ['B4']],
    ]);
    expect(structure.blocks.get('B2')?.items.map((u) => u.id)).toEqual(['U3', 'U4']);
    expect(structure.blocks.get('B3')?.items.map((u) => u.id)).toEqual(['U6', 'U7']);
    expect([...structure.units.values()].some((u) => u.text.includes('maria@'))).toBe(false);
    expect(parseResumeStructure(resume).units).toEqual(structure.units);
  });

  it('handles a résumé without headings or items', () => {
    const plain = parseResumeStructure('Maria\nFrontend há 8 anos.\n\nReact e TypeScript.');
    expect(plain.header).toEqual([]);
    expect(plain.sections).toHaveLength(1);
    expect(plain.sections[0].blocks).toHaveLength(2);
  });
});

describe('kit built only from résumé facts', () => {
  const valid = build({
    sections: [
      {
        section: 'S2',
        blocks: [
          { block: 'B3', items: ['U7'] },
          { block: 'B2', items: [] },
        ],
      },
    ],
    requirements: [
      { quote: 'experiência sólida em React e Next.js', evidence: ['U3'] },
      { quote: 'Diferencial: design system', evidence: ['U4'] },
    ],
    answers: [{ question: 'Q1', evidence: ['U3', 'U6'] }],
  });

  it('keeps dated jobs in their order, selects items inside their own block and keeps everything else', () => {
    const lines = valid.tailoredResume.split('\n');
    expect(lines.slice(0, 2)).toEqual(structure.header);
    // The model asked for Coração Labs (2018) first; the most recent job still opens the section.
    expect(valid.tailoredResume.indexOf('Ação Digital')).toBeLessThan(
      valid.tailoredResume.indexOf('Coração Labs'),
    );
    expect(valid.tailoredResume).not.toContain('Criou biblioteca'); // U6 not selected
    expect(valid.tailoredResume).toContain('- Aumentou a cobertura de testes para 85%.');
    // B2 had an empty selection: every item stays.
    expect(valid.tailoredResume).toContain('- Liderou 4 pessoas no time de design system.');
    expect(valid.tailoredResume).toContain('# Formação');
    for (const line of lines.map(strip).filter(Boolean)) expect(resumeLines).toContain(line);
  });

  it.each([
    ['keeps', 'jan/24 – atual', '05/22 – 12/23', true],
    ['reorders', 'Em casa', 'Em grupo', false],
  ])('%s blocks with the lines "%s" and "%s"', (_, first, second, kept) => {
    const projects = parseResumeStructure(
      `# Projetos\nLoja\n${first}\n- Em Vue.\n\nPainel\n${second}\n- Em React.`,
    );
    const kit = buildApplicationKit({
      structure: projects,
      questions: [],
      job,
      selection: {
        ...empty,
        sections: [
          {
            section: 'S1',
            blocks: [
              { block: 'B2', items: [] },
              { block: 'B1', items: [] },
            ],
          },
        ],
      },
    });
    expect(kit.tailoredResume.indexOf('Loja') < kit.tailoredResume.indexOf('Painel')).toBe(kept);
  });

  it('keeps each result attached to the experience it came from', () => {
    const text = valid.tailoredResume;
    const coracao = text.slice(text.indexOf('Coração Labs'), text.indexOf('# Formação'));
    expect(coracao).toContain('85%');
    expect(coracao).not.toContain('40%');
  });

  it('writes the letter from templates, literal job quotes and literal résumé lines', () => {
    expect(valid.coverLetter).toContain('Olá, equipe Acme.');
    expect(valid.coverLetter).toContain('Tenho interesse na vaga de Frontend Engineer Sênior.');
    expect(valid.coverLetter).toContain(
      '- Sobre "experiência sólida em React e Next.js": Reduziu o tempo de carregamento em 40% migrando para Next.js.',
    );
    expect(valid.coverLetter.trim().endsWith('Maria Souza')).toBe(true);
  });

  it('answers from résumé evidence and leaves personal facts to the person', () => {
    expect(valid.answers.map((a) => [a.status, a.reason])).toEqual([
      ['answered', null],
      ['needs_input', 'personal'],
      ['needs_input', 'personal'],
      ['needs_input', 'personal'],
    ]);
    expect(valid.answers[0].answer).toBe(
      'Com base no meu currículo:\n- Reduziu o tempo de carregamento em 40% migrando para Next.js.\n- Criou biblioteca de componentes em TypeScript.',
    );
  });
});

describe('invention attempts are rejected or never rendered', () => {
  it('rejects free text the model adds (skills, certifications, titles, dates)', () => {
    const invented = {
      ...empty,
      summary: 'Certificada AWS Solutions Architect, Staff Engineer desde 2015.',
    };
    expect(kitSelectionSchema.safeParse(invented).success).toBe(false);
    expect(
      kitSelectionSchema.safeParse({
        ...empty,
        answers: [{ question: 'Q1', evidence: ['U3'], text: 'Tenho 12 anos de Kubernetes.' }],
      }).success,
    ).toBe(false);
  });

  it('rejects identifiers that do not exist', () => {
    expect(() => build({ requirements: [{ quote: 'React', evidence: ['U99'] }] })).toThrow(
      new KitSelectionError('unknown_unit'),
    );
    expect(() => build({ sections: [{ section: 'S9', blocks: [] }] })).toThrow(
      new KitSelectionError('unknown_section'),
    );
  });

  it('rejects a result moved to another experience', () => {
    // "40%" belongs to Ação Digital (B2); attaching it to Coração Labs (B3) is refused.
    expect(() =>
      build({ sections: [{ section: 'S2', blocks: [{ block: 'B3', items: ['U3'] }] }] }),
    ).toThrow(new KitSelectionError('item_moved'));
    expect(() =>
      build({ sections: [{ section: 'S3', blocks: [{ block: 'B2', items: [] }] }] }),
    ).toThrow(new KitSelectionError('block_moved'));
    expect(() =>
      build({ sections: [{ section: 'S2', blocks: [{ block: 'B2', items: ['U2'] }] }] }),
    ).toThrow(new KitSelectionError('not_an_item'));
  });

  it('drops requirement quotes that are not literally in the job', () => {
    const kit = build({
      requirements: [
        { quote: 'certificação AWS obrigatória', evidence: ['U3'] },
        { quote: 'React e Next.js', evidence: ['U3'] },
      ],
    });
    expect(kit.droppedQuotes).toBe(1);
    expect(kit.requirementMatches.map((m) => m.quote)).toEqual(['React e Next.js']);
    expect(kit.coverLetter).not.toMatch(/AWS/);
  });

  it('shows the job wording, not the model wording, for a matched quote', () => {
    const kit = build({
      requirements: [{ quote: 'EXPERIÊNCIA   SÓLIDA em “React”', evidence: ['U3'] }],
    });
    expect(kit.requirementMatches).toEqual([]);
    const spaced = build({
      requirements: [{ quote: 'DIFERENCIAL:   design SYSTEM', evidence: ['U4'] }],
    });
    expect(spaced.requirementMatches[0].quote).toBe('Diferencial: design system');
    expect(spaced.coverLetter).toContain('Sobre "Diferencial: design system"');
  });

  it('marks questions without evidence as needing the person', () => {
    const own = parseKitQuestions(
      'Por que você quer trabalhar com acessibilidade?\nVocê conhece Rust?',
    );
    const kit = buildApplicationKit({
      structure,
      questions: own,
      job,
      selection: { ...empty, answers: [{ question: 'Q2', evidence: [] }] },
    });
    expect(kit.answers.map((a) => [a.status, a.reason, a.answer])).toEqual([
      ['needs_input', 'no_evidence', null],
      ['needs_input', 'no_evidence', null],
    ]);
  });

  it('refuses answers to questions that were never sent to the model', () => {
    expect(() => build({ answers: [{ question: 'Q2', evidence: ['U3'] }] })).toThrow(
      new KitSelectionError('unknown_question'),
    );
  });

  it('falls back to a generic letter when no quote is valid', () => {
    const kit = build({});
    expect(kit.coverLetter).toContain('Meu currículo segue junto com esta mensagem.');
    const allowed = new Set([
      'Olá, equipe Acme.',
      'Tenho interesse na vaga de Frontend Engineer Sênior.',
      'Meu currículo segue junto com esta mensagem.',
      'Fico à disposição para conversar.',
      'Maria Souza',
    ]);
    for (const line of kit.coverLetter.split('\n').filter(Boolean)) expect(allowed).toContain(line);
  });
});

describe('questions', () => {
  it('detects personal questions regardless of accents, case or language', () => {
    for (const text of [
      'Pretensão salarial',
      'QUAL A SUA REMUNERAÇÃO ESPERADA?',
      'Do you have work authorization in Brazil?',
      'Will you require visa sponsorship?',
      'Quando você pode começar?',
      'Aceita mudança para Lisboa?',
      'Qual o seu CPF?',
    ])
      expect(isPersonalQuestion(text), text).toBe(true);
    for (const text of ['Conte sobre um projeto com React.', 'Como você testa interfaces?'])
      expect(isPersonalQuestion(text), text).toBe(false);
  });

  it('parses one question per line without numbering or duplicates', () => {
    expect(
      parseKitQuestions('1. Por que React?\n- por que react?\n\n2) Fale de testes').map(
        (q) => q.text,
      ),
    ).toEqual(['Por que React?', 'Fale de testes']);
  });
});

describe('structural edge cases', () => {
  it('rejects every kind of duplicate reference', () => {
    const cases: [Partial<KitSelection>, string][] = [
      [
        {
          sections: [
            { section: 'S1', blocks: [] },
            { section: 'S1', blocks: [] },
          ],
        },
        'duplicate_section',
      ],
      [
        {
          sections: [
            {
              section: 'S2',
              blocks: [
                { block: 'B2', items: [] },
                { block: 'B2', items: [] },
              ],
            },
          ],
        },
        'duplicate_block',
      ],
      [
        { sections: [{ section: 'S2', blocks: [{ block: 'B2', items: ['U3', 'U3'] }] }] },
        'duplicate_item',
      ],
      [
        { requirements: [{ quote: 'React e Next.js', evidence: ['U3', 'U3'] }] },
        'duplicate_evidence',
      ],
      [
        {
          answers: [
            { question: 'Q1', evidence: [] },
            { question: 'Q1', evidence: ['U3'] },
          ],
        },
        'duplicate_answer',
      ],
    ];
    for (const [selection, reason] of cases)
      expect(() => build(selection), reason).toThrow(new KitSelectionError(reason));
  });

  it('uses at most three pairs in the letter and greets without a company', () => {
    const quotes = [
      'experiência sólida em React',
      'React e Next.js',
      'Diferencial: design system',
      'testes automatizados',
    ];
    const kit = buildApplicationKit({
      structure,
      questions,
      job: { ...job, company: null },
      selection: { ...empty, requirements: quotes.map((quote) => ({ quote, evidence: ['U3'] })) },
    });
    expect(kit.requirementMatches).toHaveLength(4);
    expect(kit.coverLetter.match(/^- Sobre/gm)).toHaveLength(3);
    expect(kit.coverLetter.startsWith('Olá.\n')).toBe(true);
  });

  it('parses empty, Windows line endings, other bullets and headings without space', () => {
    expect(parseResumeStructure('').units.size).toBe(0);
    expect(parseResumeStructure('   \n\n ').units.size).toBe(0);
    const windows = parseResumeStructure('# Experiência\r\nAcme — Dev\r\n• Fez A\r\n* Fez B');
    expect(windows.sections[0].heading).toBe('Experiência');
    expect(windows.blocks.get('B1')?.items.map((u) => u.text)).toEqual(['Fez A', 'Fez B']);
    // "#Titulo" (no space) is not a heading: it is kept as a plain line.
    expect(parseResumeStructure('#Titulo\nTexto').sections[0].heading).toBeNull();
    // Only a header: no unit is available to the model.
    expect(parseResumeStructure('Maria\nmaria@x.test\n# Experiência').units.size).toBe(0);
  });
});

describe('résumé text copied from a PDF', () => {
  const fromPdf = `Pessoa Fictícia
pessoa@exemplo.test
Summary
Engenheira com mais de 4 anos de experiência no desenvolvimento e evolução de produtos
digitais, usando workflows AI-
native no dia a dia.
Professional Experience
Frontend Developer, Alfa
Atuo no desenvolvimento de aplicações relacionadas a
crédito e cartão.
•Desenvolvimento de aplicações com React, TypeScript, Next.js,
Ant Design e Styled Components.
07/2024 – Present
•Implementação e manutenção de testes automatizados com Vitest e Testing
Library, com foco em comportamento.
Frontend Developer, Beta
Atuei em uma plataforma.
•Interfaces responsivas.
Skills
Engenharia Git • CI/CD • Docker
• AWS
Certificates
Design Systems`;
  const parsed = parseResumeStructure(fromPdf);

  it('joins wrapped lines, reads bullets glued to the text and keeps the dates with the job', () => {
    const work = parsed.sections.find((section) => section.heading === 'Professional Experience')!;
    expect(
      work.blocks.map((block) => ({
        lines: block.lines.map((line) => line.text),
        items: block.items.map((item) => item.text),
      })),
    ).toEqual([
      {
        lines: [
          'Frontend Developer, Alfa',
          'Atuo no desenvolvimento de aplicações relacionadas a crédito e cartão.',
          '07/2024 – Present',
        ],
        items: [
          'Desenvolvimento de aplicações com React, TypeScript, Next.js, Ant Design e Styled Components.',
          'Implementação e manutenção de testes automatizados com Vitest e Testing Library, com foco em comportamento.',
        ],
      },
      {
        lines: ['Frontend Developer, Beta', 'Atuei em uma plataforma.'],
        items: ['Interfaces responsivas.'],
      },
    ]);
    expect(parsed.sections[0].blocks[0].lines[0].text).toContain('AI-native no dia a dia.');
    expect(parsed.sections.map((section) => section.heading)).toEqual([
      'Summary',
      'Professional Experience',
      'Skills',
      'Certificates',
    ]);
    expect(parsed.sections[2].blocks[0].lines[0].text).toBe(
      'Engenharia Git • CI/CD • Docker • AWS',
    );
  });

  it('keeps the blocks in order, since a line break may still be ambiguous', () => {
    const work = parsed.sections[1];
    const kit = buildApplicationKit({
      structure: parsed,
      questions: [],
      job,
      selection: {
        ...empty,
        sections: [
          {
            section: work.id,
            blocks: [...work.blocks].reverse().map((block) => ({
              block: block.id,
              items: [...block.items].reverse().map((item) => item.id),
            })),
          },
        ],
      },
    });
    const at = (text: string) => kit.tailoredResume.indexOf(text);
    expect(at('Alfa')).toBeGreaterThan(-1);
    expect(at('Alfa')).toBeLessThan(at('Beta'));
    expect(at('- Implementação')).toBeLessThan(at('- Desenvolvimento'));
  });

  it('never joins lines of a résumé typed by hand', () => {
    const typed = parseResumeStructure(
      '# Experiência\nAlfa — Dev\n- Reduziu o tempo de carregamento das telas principais em 40%\nBeta — Dev\n- criou telas',
    );
    expect(typed.sections[0].blocks.map((block) => block.lines[0].text)).toEqual([
      'Alfa — Dev',
      'Beta — Dev',
    ]);
  });
});
