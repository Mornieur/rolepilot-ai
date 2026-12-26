// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const generateContent = vi.fn();
vi.mock('server-only', () => ({}));
vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent };
  },
}));

import { parseKitQuestions } from '../questions';
import { parseResumeStructure } from '../resume-structure';
import { ApplicationKitError, generateApplicationKit } from './generate-kit';

const job = {
  title: 'Frontend Engineer',
  company: 'Acme',
  description: `Experiência com Next.js e React. ${'Colaborar com produto e design em entregas frequentes, '.repeat(6)}. Desejável Kubernetes em produção.`,
};
const resume = `Pessoa Fictícia
pessoa@exemplo.test

# Experiência
Ação Digital — Engenheira Frontend (2021–2024)
- Reduziu o carregamento em 40% com Next.js.
- Liderou 4 pessoas.`;
const questions = parseKitQuestions('Fale de performance web.');
const none = { requirements: [], sections: [], answers: [] };
const reply = (selection: unknown) => ({ text: JSON.stringify(selection) });
const run = (resumeContent = resume) => generateApplicationKit({ resumeContent, job, questions });

/** Every shown résumé line must exist in the base résumé. */
function expectOnlyBaseLines(text: string, base: string) {
  const known = new Set(base.split('\n').map((line) => line.replace(/^#\s+|^-\s+/, '').trim()));
  for (const line of text.split('\n').map((l) => l.replace(/^#\s+|^-\s+/, '').trim()))
    if (line) expect(known).toContain(line);
}

describe('recoverable kit answers', () => {
  beforeEach(() => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key');
    vi.stubEnv('GEMINI_BASE_URL', '');
    generateContent.mockReset();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => vi.unstubAllEnvs());

  it('drops one unusable quote instead of losing the whole kit', async () => {
    generateContent.mockResolvedValue(
      reply({
        ...none,
        requirements: [
          { quote: 'React', evidence: ['U2'] },
          { quote: job.description.slice(0, 260), evidence: ['U2'] },
          { quote: 'Experiência com Next.js', evidence: ['U2'] },
        ],
      }),
    );
    const { kit } = await run();
    expect(kit.requirementMatches.map((match) => match.quote)).toEqual(['Experiência com Next.js']);
    expect(kit.droppedQuotes).toBe(2);
  });

  it('ignores repeated ids and line ids listed as items, which add no fact', async () => {
    generateContent.mockResolvedValue(
      reply({
        ...none,
        sections: [{ section: 'S1', blocks: [{ block: 'B1', items: ['U1', 'U3', 'U3', 'U2'] }] }],
        answers: [{ question: 'Q1', evidence: ['U2', 'U2'] }],
      }),
    );
    const { kit } = await run();
    expect(kit.tailoredResume.indexOf('Liderou')).toBeLessThan(kit.tailoredResume.indexOf('40%'));
    expect(kit.tailoredResume.match(/Liderou/g)).toHaveLength(1);
    expectOnlyBaseLines(kit.tailoredResume, resume);
  });

  // Real case: a résumé typed as plain paragraphs, so nearly every unit is a line, not an item.
  it('builds the kit of a résumé without bullets when the model lists its lines as items', async () => {
    const plain = `Pessoa Fictícia
pessoa@exemplo.test

Experiência

Ação Digital — Engenheira Frontend (2021–2024)

Reduziu o carregamento em 40% com Next.js.
Liderou 4 pessoas.

Beta Sistemas — Desenvolvedora (2018–2021)

Criou o design system em React.

Formação

Universidade Exemplo`;
    const structure = parseResumeStructure(plain);
    const [work] = structure.sections;
    const [first, ...others] = work.blocks;
    generateContent.mockResolvedValue(
      reply({
        requirements: [{ quote: 'Experiência com Next.js', evidence: [others[0].lines[0].id] }],
        // Lines of other blocks as items of the first one.
        sections: [
          {
            section: work.id,
            blocks: [{ block: first.id, items: others.flatMap((b) => b.lines.map((l) => l.id)) }],
          },
        ],
        answers: [],
      }),
    );
    const { kit } = await run(plain);
    expectOnlyBaseLines(kit.tailoredResume, plain);
    const lines = (text: string) => text.split('\n').filter((line) => line.trim()).length;
    expect(lines(kit.tailoredResume)).toBe(lines(plain));
    expect(kit.requirementMatches).toEqual([
      {
        quote: 'Experiência com Next.js',
        evidence: ['Reduziu o carregamento em 40% com Next.js.'],
      },
    ]);
  });

  it('discards wrong ids and extra text, keeps the valid rest and never shows the invention', async () => {
    generateContent.mockResolvedValue(
      reply({
        summary: 'Certificada AWS.',
        requirements: [
          { quote: 'Experiência com Next.js', evidence: ['U99', 'S1', 'U2'], note: 'AWS' },
          { quote: 'Desejável Kubernetes', evidence: ['U99'] },
        ],
        sections: [
          { section: 'S9', blocks: [] },
          {
            section: 'S1',
            blocks: [
              { block: 'B9', items: [] },
              { block: 'B1', items: ['U99', 'U3'] },
            ],
          },
        ],
        answers: [
          { question: 'Q9', evidence: ['U2'] },
          { question: 'Q1', evidence: ['U99', 'U2'] },
        ],
      }),
    );
    const { kit } = await run();
    expect(kit.requirementMatches).toEqual([
      {
        quote: 'Experiência com Next.js',
        evidence: ['Reduziu o carregamento em 40% com Next.js.'],
      },
      { quote: 'Desejável Kubernetes', evidence: [] },
    ]);
    expect(kit.answers).toHaveLength(1);
    expect(kit.answers[0].answer).toContain('40%');
    expectOnlyBaseLines(kit.tailoredResume, resume);
    expect(JSON.stringify(kit)).not.toMatch(/AWS|U99/);
    expect(kit.coverLetter).not.toMatch(/Kubernetes/);
    expect(console.warn).toHaveBeenCalledWith(expect.stringMatching(/discarded_ids:\d+/));
  });

  it('refuses an answer in which nothing points to the résumé or the job', async () => {
    for (const selection of [
      { ...none, requirements: [{ quote: 'React', evidence: ['U99'] }] },
      { ...none, sections: [{ section: 'S1', blocks: [{ block: 'B9', items: [] }] }] },
      { ...none, answers: [{ question: 'Q1', evidence: ['U99'] }] },
      { ...none, summary: 'Certificada AWS.' },
      { requirements: 'React' },
    ]) {
      generateContent.mockResolvedValueOnce(reply(selection));
      await expect(run()).rejects.toEqual(new ApplicationKitError('invalid'));
    }
  });

  it('keeps a requirement without evidence so it can be shown as absent', async () => {
    generateContent.mockResolvedValue(
      reply({ ...none, requirements: [{ quote: 'Desejável Kubernetes', evidence: [] }] }),
    );
    const { kit } = await run();
    expect(kit.requirementMatches).toEqual([{ quote: 'Desejável Kubernetes', evidence: [] }]);
    expect(kit.coverLetter).not.toMatch(/Kubernetes/);
  });

  it('leaves room for a long résumé and names a cut answer as incomplete', async () => {
    const long = [
      'Pessoa Fictícia',
      '# Experiência',
      ...Array.from({ length: 60 }, (_, role) => [
        `Empresa ${role} — Engenheira (20${10 + (role % 10)})`,
        ...Array.from({ length: 8 }, (_, item) => `- Entrega ${role}.${item} com impacto.`),
      ]).flat(),
    ].join('\n');
    const structure = parseResumeStructure(long);
    const full = {
      ...none,
      sections: structure.sections.map((section) => ({
        section: section.id,
        blocks: section.blocks.map((block) => ({
          block: block.id,
          items: block.items.map((item) => item.id),
        })),
      })),
    };
    // Gemini stops at maxOutputTokens; JSON ids cost about one token per two characters.
    generateContent.mockImplementation(({ config }) => {
      const text = JSON.stringify(full);
      const limit = config.maxOutputTokens * 2;
      return Promise.resolve({
        text: text.slice(0, limit),
        candidates: [{ finishReason: text.length > limit ? 'MAX_TOKENS' : 'STOP' }],
      });
    });
    const { kit } = await run(long);
    expectOnlyBaseLines(kit.tailoredResume, long);

    generateContent.mockResolvedValue({
      text: '{"requirements":[',
      candidates: [{ finishReason: 'MAX_TOKENS' }],
    });
    await expect(run(long)).rejects.toEqual(new ApplicationKitError('incomplete'));
  });

  it('keeps name and contact out of the request when the résumé has no "# " headings', async () => {
    generateContent.mockResolvedValue(reply(none));
    await run(
      'Pessoa Fictícia\nSão Paulo · pessoa@exemplo.test\n\nExperiência\nAção Digital — Dev\n- Criou telas.\n\nFormação\nUSP',
    );
    const { contents } = generateContent.mock.calls[0][0];
    expect(contents).not.toMatch(/Pessoa Fictícia|pessoa@exemplo/);
    expect(JSON.parse(contents).resume.sections.map((s: { heading: string }) => s.heading)).toEqual(
      ['Experiência', 'Formação'],
    );
  });
});
