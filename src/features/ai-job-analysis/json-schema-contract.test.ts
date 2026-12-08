import { describe, expect, it } from 'vitest';

import frozenContract from './__fixtures__/gemini-response-schema.v1.json';
import { aiJobAnalysisJsonSchema, aiJobAnalysisSchema } from './schema';

/**
 * JSON Schema keywords the live Gemini contract already used (and the canary accepted) before the
 * schema was derived with `z.toJSONSchema`. A derived schema must stay inside this subset.
 */
const ACCEPTED_KEYWORDS = new Set([
  'type',
  'properties',
  'required',
  'additionalProperties',
  'items',
  'enum',
  'const',
  'minLength',
  'maxLength',
  'maxItems',
  'minimum',
  'maximum',
]);

function keywords(schema: unknown, found = new Set<string>()): Set<string> {
  if (!schema || typeof schema !== 'object') return found;
  for (const [key, value] of Object.entries(schema)) {
    found.add(key);
    if (key === 'properties')
      for (const child of Object.values(value as object)) keywords(child, found);
    else if (key === 'items') keywords(value, found);
  }
  return found;
}

describe('Gemini response schema derived from Zod', () => {
  it('is identical to the hand-written v1 contract it replaced', () => {
    expect(aiJobAnalysisJsonSchema).toEqual(frozenContract);
  });

  it('uses only keywords from the subset Gemini already accepted', () => {
    expect(
      [...keywords(aiJobAnalysisJsonSchema)].filter((key) => !ACCEPTED_KEYWORDS.has(key)),
    ).toEqual([]);
  });

  it('accepts and rejects the same payloads as the Zod validator', () => {
    const valid = {
      recommendation: 'apply',
      confidence: 'high',
      summary: 'Boa aderência em React.',
      strengths: [{ title: 'React', evidence: 'Cinco anos de React.' }],
      gaps: [],
      risks: [],
      interviewFocus: ['Arquitetura'],
      deterministicAssessment: { score: 80, eligible: true },
    };
    expect(aiJobAnalysisSchema.safeParse(valid).success).toBe(true);
    for (const invalid of [
      { ...valid, recommendation: 'maybe' },
      { ...valid, summary: '' },
      { ...valid, risks: ['a', 'b', 'c', 'd', 'e'] },
      { ...valid, deterministicAssessment: { score: 80.5, eligible: true } },
      { ...valid, deterministicAssessment: { score: 80, eligible: false } },
    ])
      expect(aiJobAnalysisSchema.safeParse(invalid).success).toBe(false);
    // Known difference, unchanged by the migration: the model is told `additionalProperties: false`,
    // while the Zod validator strips unknown keys instead of rejecting the whole answer.
    expect(aiJobAnalysisSchema.parse({ ...valid, extra: true })).toEqual(valid);
  });
});
