import { describe, expect, it } from 'vitest';

import { kitSteps, shapeKitInsights } from './insights';

type Input = Parameters<typeof kitSteps>[0];
const analysis = {
  analysis: {
    strengths: [{ title: 'React', evidence: 'x'.repeat(400) }],
    gaps: [{ title: 'React Native', severity: 'high', explanation: 'Não aparece.' }],
  },
} as unknown as Input['analysis'];
const dossier = {
  status: 'completed',
  structuredResult: {
    company: { engineeringContext: 'Microfrontends em React.' },
    preparation: { mustReview: [{ topic: 'Design system', why: '', evidence: [] }] },
    candidateFit: { alreadyStrong: ['TypeScript'], realGaps: ['Redux'] },
    applicationPositioning: { emphasize: ['Produtos financeiros'] },
  },
} as unknown as Input['dossier'];

const missingKitSteps = (input: Input) =>
  kitSteps(input)
    .filter((step) => !step.done)
    .map((step) => step.id);

describe('steps before the job résumé', () => {
  it('asks for the analysis and the research, and unlocks with both', () => {
    expect(missingKitSteps({ analysis: null, dossier: null, canAnalyze: true })).toEqual([
      'analysis',
      'research',
    ]);
    expect(missingKitSteps({ analysis, dossier: null, canAnalyze: true })).toEqual(['research']);
    expect(missingKitSteps({ analysis, dossier, canAnalyze: true })).toEqual([]);
  });

  it('does not count a failed research, nor ask for an analysis the app does not offer', () => {
    const failed = { status: 'failed', structuredResult: null } as Input['dossier'];
    expect(missingKitSteps({ analysis, dossier: failed, canAnalyze: true })).toEqual(['research']);
    expect(missingKitSteps({ analysis: null, dossier, canAnalyze: false })).toEqual([]);
  });

  it('does not list an analysis that was never made and is not offered', () => {
    expect(kitSteps({ analysis: null, dossier: null, canAnalyze: false })).toEqual([
      { id: 'research', done: false },
    ]);
  });

  it('keeps hints from the research even when the analysis lists many', () => {
    const many = Array.from({ length: 6 }, (_, i) => ({ title: `T${i}`, evidence: 'e' }));
    const full = { analysis: { strengths: many, gaps: many } } as unknown as Input['analysis'];
    const insights = shapeKitInsights({ analysis: full, dossier });
    expect(insights.strengths).toContain('TypeScript');
    expect(insights.gaps).toContain('Redux');
  });

  it('keeps only short hints from both sources', () => {
    const insights = shapeKitInsights({ analysis, dossier });
    expect(insights.strengths[0]).toHaveLength(200);
    expect(insights).toMatchObject({
      gaps: ['React Native', 'Redux'],
      emphasize: ['Produtos financeiros'],
      expectedTopics: ['Design system'],
      companyContext: 'Microfrontends em React.',
    });
  });
});
