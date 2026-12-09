import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { createHash } from 'node:crypto';

import { getAiAnalysisInputFingerprint, getAiAnalysisStaleness } from './fingerprint';
import { shapeAiJobRequest } from './request-shaping';

const profile = {
  id: 'profile',
  name: 'Maria',
  desiredRoles: ['  Frontend   Engineer '],
  acceptedSeniorities: ['senior' as const],
  requiredSkills: ['React'],
  preferredSkills: [],
  excludedSkills: [],
  acceptedWorkModels: ['remote' as const],
  locations: ['Brazil'],
};
const job = {
  id: 'job',
  provider: 'greenhouse' as const,
  targetCompanyId: 'company',
  externalId: 'external',
  title: 'Frontend Engineer',
  location: 'Remote',
  descriptionText: 'React and TypeScript role',
  originalUrl: 'https://example.test',
  sourceUpdatedAt: null,
  language: null,
  departments: [],
  offices: [],
  firstSeenAt: '2026-08-01T00:00:00Z',
  lastSeenAt: '2026-08-01T00:00:00Z',
  createdAt: '2026-08-01T00:00:00Z',
  updatedAt: '2026-08-01T00:00:00Z',
};
const evaluation = {
  profileId: profile.id,
  job,
  eligible: true,
  status: 'eligible' as const,
  evaluatedAt: '2026-08-01T00:00:00Z',
  score: 80,
  reasons: [],
  matchedKeywords: [],
  matchedRequiredKeywords: [],
  matchedPreferredKeywords: [],
  excludedKeywordMatches: [],
  titleMatch: { matched: true, matchedTerms: [] },
  seniorityMatch: { matched: null, detectedSeniorities: [] },
  locationMatch: { matched: null, matchedTerms: [] },
  workModelMatch: { matched: null, detectedModels: [] },
};

describe('AI analysis input fingerprint', () => {
  it('is deterministic after bounded request shaping', () => {
    expect(getAiAnalysisInputFingerprint(profile, job, evaluation)).toBe(
      getAiAnalysisInputFingerprint(profile, job, evaluation),
    );
  });
  it('uses normalized whitespace and changes for relevant profile or job context', () => {
    expect(
      getAiAnalysisInputFingerprint(
        { ...profile, desiredRoles: ['Frontend Engineer'] },
        job,
        evaluation,
      ),
    ).toBe(getAiAnalysisInputFingerprint(profile, job, evaluation));
    expect(
      getAiAnalysisInputFingerprint(
        profile,
        { ...job, descriptionText: 'Different requirement' },
        evaluation,
      ),
    ).not.toBe(getAiAnalysisInputFingerprint(profile, job, evaluation));
    expect(
      getAiAnalysisInputFingerprint({ ...profile, requiredSkills: ['Python'] }, job, evaluation),
    ).not.toBe(getAiAnalysisInputFingerprint(profile, job, evaluation));
  });
});

describe('AI analysis staleness', () => {
  // What the v1 contract (no language instruction) stored: a hash of the shaped input only.
  const v1Fingerprint = createHash('sha256')
    .update(JSON.stringify(shapeAiJobRequest(profile, job, evaluation)))
    .digest('hex');

  it('treats an analysis made under the current contract with the same data as current', () => {
    const current = getAiAnalysisInputFingerprint(profile, job, evaluation);
    expect(getAiAnalysisStaleness(current, profile, job, evaluation)).toBeNull();
  });
  it('never shows a v1 (possibly English) analysis as current, and says the contract changed', () => {
    expect(v1Fingerprint).not.toBe(getAiAnalysisInputFingerprint(profile, job, evaluation));
    expect(getAiAnalysisStaleness(v1Fingerprint, profile, job, evaluation)).toBe('contract');
  });
  it('reports a data change when the job or profile changed, whatever the contract', () => {
    const changedJob = { ...job, descriptionText: 'Different requirement' };
    expect(getAiAnalysisStaleness(v1Fingerprint, profile, changedJob, evaluation)).toBe('data');
    const current = getAiAnalysisInputFingerprint(profile, job, evaluation);
    expect(getAiAnalysisStaleness(current, profile, changedJob, evaluation)).toBe('data');
    expect(getAiAnalysisStaleness(null, profile, job, evaluation)).toBe('data');
  });
});
