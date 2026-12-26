import { beforeEach, describe, expect, it, vi } from 'vitest';

const deps = vi.hoisted(() => ({
  user: vi.fn(),
  profiles: vi.fn(),
  job: vi.fn(),
  resume: vi.fn(),
  generate: vi.fn(),
  find: vi.fn(),
  insert: vi.fn(),
  lock: vi.fn(),
  release: vi.fn(),
  analysis: vi.fn(),
  dossier: vi.fn(),
  evaluate: vi.fn(),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/features/auth/server/auth', () => ({
  requireCurrentUser: deps.user,
  AuthenticationRequiredError: class extends Error {},
}));
vi.mock('@/features/profiles/server/candidate-profiles', () => ({
  listCandidateProfilesForUser: deps.profiles,
}));
vi.mock('@/features/jobs/server/persisted-jobs', () => ({ getPersistedJobById: deps.job }));
vi.mock('@/features/companies/server/target-companies', () => ({
  getTargetCompanyById: vi.fn().mockResolvedValue({ name: 'VTEX' }),
}));
vi.mock('@/features/resume/server/resumes', () => ({
  getResume: deps.resume,
  ResumeDataError: class extends Error {},
}));
vi.mock('@/features/ai-job-analysis/server/job-ai-analyses', () => ({
  getLatestAiAnalysis: deps.analysis,
  JobAiAnalysisDataError: class extends Error {},
}));
vi.mock('@/features/opportunity-intelligence/server/dossiers', () => ({
  getLatestResearchDossier: deps.dossier,
  OpportunityResearchDataError: class extends Error {},
}));
vi.mock('@/features/job-evaluation/evaluate', () => ({ evaluateJob: deps.evaluate }));
vi.mock('@/features/application-kit/server/generate-kit', async () => {
  class ApplicationKitError extends Error {}
  return { generateApplicationKit: deps.generate, ApplicationKitError };
});
vi.mock('@/features/application-kit/server/kits', () => ({
  ApplicationKitDataError: class extends Error {},
  DuplicateKitRequestError: class extends Error {},
  findApplicationKitByRequest: deps.find,
  insertApplicationKit: deps.insert,
  tryLockApplicationKit: deps.lock,
  releaseApplicationKitLock: deps.release,
}));

import { ApplicationKitError } from '@/features/application-kit/server/generate-kit';
import {
  ApplicationKitDataError,
  DuplicateKitRequestError,
} from '@/features/application-kit/server/kits';
import { generateApplicationKitAction } from './actions';

const own = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const sharedJob = '33333333-3333-4333-8333-333333333333';
const requestId = '44444444-4444-4444-8444-444444444444';
const kit = {
  tailoredResume: 'x',
  coverLetter: 'y',
  requirementMatches: [],
  answers: [],
  droppedQuotes: 0,
};
const form = (overrides: Record<string, string> = {}) => {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    profileId: own,
    jobId: sharedJob,
    requestId,
    ...overrides,
  }))
    data.set(key, value);
  return data;
};
const act = (overrides?: Record<string, string>) =>
  generateApplicationKitAction({ status: 'idle' }, form(overrides));

describe('generateApplicationKitAction', () => {
  beforeEach(() => {
    for (const fn of Object.values(deps)) fn.mockReset();
    deps.user.mockResolvedValue({ id: 'user-1', role: 'user' });
    deps.profiles.mockResolvedValue([{ id: own }]);
    deps.job.mockResolvedValue({
      id: sharedJob,
      title: 'Frontend',
      ownerProfileId: null,
      targetCompanyId: 'c',
      companyName: null,
      descriptionText: 'React',
    });
    deps.resume.mockResolvedValue({
      profileId: own,
      content: '# X\n- y',
      source: 'pasted',
      updatedAt: '2026-12-07T00:00:00Z',
    });
    deps.evaluate.mockReturnValue({ eligible: true });
    deps.analysis.mockResolvedValue({
      analysis: { strengths: [{ title: 'React', evidence: 'No perfil.' }], gaps: [] },
    });
    deps.dossier.mockResolvedValue({
      status: 'completed',
      structuredResult: {
        company: { engineeringContext: 'React' },
        preparation: { mustReview: [] },
        candidateFit: { alreadyStrong: [], realGaps: [] },
        applicationPositioning: { emphasize: ['Design system'] },
      },
    });
    deps.find.mockResolvedValue(null);
    deps.lock.mockResolvedValue('lock-token');
    deps.release.mockResolvedValue(undefined);
    deps.generate.mockResolvedValue({
      kit,
      model: 'm',
      latencyMs: 1,
      inputTokens: null,
      outputTokens: null,
      totalTokens: null,
    });
    deps.insert.mockImplementation(async (input) => ({ ...input, id: 'k', createdAt: 'now' }));
  });

  const nothingGenerated = () => {
    expect(deps.resume).not.toHaveBeenCalled();
    expect(deps.generate).not.toHaveBeenCalled();
    expect(deps.insert).not.toHaveBeenCalled();
  };

  it('generates and stores a kit tied to the résumé fingerprint, then releases the lock', async () => {
    const state = await act({ questions: 'Fale de React.\nPretensão salarial?' });
    expect(state.status).toBe('success');
    expect(deps.generate.mock.calls[0][0].job).toEqual({
      title: 'Frontend',
      company: 'VTEX',
      description: 'React',
    });
    const stored = deps.insert.mock.calls[0][0];
    expect(stored.resumeFingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(stored.questions).toEqual(['Fale de React.', 'Pretensão salarial?']);
    expect(deps.release).toHaveBeenCalledWith(own, sharedJob, 'lock-token');
  });

  it('waits for the analysis and the research, and then sends what they found', async () => {
    for (const [missing, name] of [
      [deps.analysis, 'a análise da vaga'],
      [deps.dossier, 'a pesquisa da empresa'],
    ] as const) {
      missing.mockResolvedValueOnce(null);
      await expect(act()).resolves.toEqual({
        status: 'error',
        message: `Faça primeiro ${name}, acima nesta página.`,
      });
    }
    expect(deps.lock).not.toHaveBeenCalled();
    expect(deps.generate).not.toHaveBeenCalled();
    await act();
    expect(deps.generate.mock.calls[0][0].insights).toMatchObject({
      strengths: ['React: No perfil.'],
      emphasize: ['Design system'],
    });
  });

  it('does not read the résumé or call Gemini for another account profile', async () => {
    await expect(act({ profileId: other })).resolves.toEqual({
      status: 'error',
      message: 'Vaga ou perfil indisponível.',
    });
    nothingGenerated();
  });

  it('does not generate for a manual job owned by another profile', async () => {
    deps.job.mockResolvedValue({
      id: sharedJob,
      title: 'x',
      ownerProfileId: other,
      descriptionText: '',
    });
    await expect(act()).resolves.toEqual({
      status: 'error',
      message: 'Vaga ou perfil indisponível.',
    });
    nothingGenerated();
  });

  it('does not generate a new kit for a job closed at the source', async () => {
    deps.job.mockResolvedValue({ ...(await deps.job()), isActive: false });
    await expect(act()).resolves.toEqual({
      status: 'error',
      message: 'Esta vaga foi encerrada na fonte. Os kits anteriores continuam no histórico.',
    });
    nothingGenerated();
  });

  it('asks for a base résumé before calling Gemini', async () => {
    deps.resume.mockResolvedValue(null);
    const state = await act();
    expect(state).toMatchObject({
      status: 'error',
      message: expect.stringMatching(/currículo-base/),
    });
    expect(deps.generate).not.toHaveBeenCalled();
    expect(deps.lock).not.toHaveBeenCalled();
  });

  it('keeps previous kits when Gemini fails: nothing is written, the lock is released', async () => {
    deps.generate.mockRejectedValue(
      Object.assign(new ApplicationKitError('invalid'), {
        message: 'O modelo devolveu um resultado inválido.',
      }),
    );
    await expect(act()).resolves.toEqual({
      status: 'error',
      message: 'O modelo devolveu um resultado inválido.',
    });
    expect(deps.insert).not.toHaveBeenCalled();
    expect(deps.release).toHaveBeenCalled();
  });

  it('returns the stored kit for a resubmitted request without calling Gemini again', async () => {
    deps.find.mockResolvedValue({ id: 'k0', kit });
    await expect(act()).resolves.toMatchObject({ status: 'success', kit: { id: 'k0' } });
    expect(deps.generate).not.toHaveBeenCalled();
    expect(deps.lock).not.toHaveBeenCalled();
  });

  it('refuses a concurrent generation (double click) without calling Gemini', async () => {
    deps.lock.mockResolvedValue(null);
    await expect(act()).resolves.toMatchObject({
      status: 'error',
      message: expect.stringMatching(/em andamento/),
    });
    expect(deps.generate).not.toHaveBeenCalled();
    expect(deps.release).not.toHaveBeenCalled();
  });

  it('returns the kit of a parallel submit of the same click instead of failing', async () => {
    deps.insert.mockRejectedValue(new DuplicateKitRequestError());
    deps.find
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'k1', kit });
    await expect(act()).resolves.toMatchObject({ status: 'success', kit: { id: 'k1' } });
    expect(deps.release).toHaveBeenCalledWith(own, sharedJob, 'lock-token');
  });

  it('does not call Gemini when the same click finished while waiting for the lock', async () => {
    deps.find.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'k2', kit });
    await expect(act()).resolves.toMatchObject({ status: 'success', kit: { id: 'k2' } });
    expect(deps.generate).not.toHaveBeenCalled();
  });

  it('keeps previous kits when saving fails', async () => {
    deps.insert.mockRejectedValue(
      Object.assign(new ApplicationKitDataError(), {
        message: 'O kit não pôde ser salvo. Tente novamente.',
      }),
    );
    await expect(act()).resolves.toEqual({
      status: 'error',
      message: 'O kit não pôde ser salvo. Tente novamente.',
    });
    expect(deps.release).toHaveBeenCalled();
  });

  it('validates the request and the question size on the server', async () => {
    await expect(act({ requestId: 'x' })).resolves.toMatchObject({ status: 'error' });
    await expect(act({ questions: 'a'.repeat(4_001) })).resolves.toMatchObject({ status: 'error' });
    expect(deps.profiles).not.toHaveBeenCalled();
  });
});
