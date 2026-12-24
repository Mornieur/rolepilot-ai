import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const dependencies = vi.hoisted(() => ({
  generate: vi.fn(),
  persist: vi.fn(),
  latest: vi.fn(),
  fingerprint: vi.fn(),
  ownership: vi.fn(),
}));
vi.mock('@/features/auth/server/auth', () => ({
  requireCurrentUser: vi
    .fn()
    .mockResolvedValue({ id: '11111111-1111-4111-8111-111111111111', role: 'user' }),
  AuthorizationError: class AuthorizationError extends Error {},
}));
vi.mock('@/features/profiles/server/supabase', () => ({
  getSupabaseServerClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: dependencies.ownership }) }) }),
  }),
}));
vi.mock('@/features/ai-job-analysis/analyze-job', () => ({
  generateEligibleJobAnalysis: dependencies.generate,
  currentAnalysisFingerprint: dependencies.fingerprint,
}));
vi.mock('@/features/ai-job-analysis/server/job-ai-analyses', () => ({
  JobAiAnalysisDataError: class JobAiAnalysisDataError extends Error {},
  persistSuccessfulAiAnalysis: dependencies.persist,
  getLatestAiAnalysis: dependencies.latest,
}));
import { analyzeJobAction } from './actions';
import { initialAiAnalysisActionState } from './action-state';

const form = () => new FormData();
describe('AI analysis action persistence flow', () => {
  beforeEach(() => {
    dependencies.generate.mockReset().mockResolvedValue({
      profileId: '11111111-1111-4111-8111-111111111111',
      jobId: '22222222-2222-4222-8222-222222222222',
    });
    dependencies.persist.mockReset().mockResolvedValue({ id: 'analysis' });
    dependencies.latest.mockReset().mockResolvedValue(null);
    dependencies.fingerprint.mockReset().mockResolvedValue('fingerprint-now');
    dependencies.ownership
      .mockReset()
      .mockResolvedValue({ data: { user_id: '11111111-1111-4111-8111-111111111111' } });
  });
  it('generates once then persists once', async () => {
    const data = form();
    data.set('profileId', '11111111-1111-4111-8111-111111111111');
    data.set('jobId', '22222222-2222-4222-8222-222222222222');
    await expect(analyzeJobAction(initialAiAnalysisActionState, data)).resolves.toMatchObject({
      status: 'success',
    });
    expect(dependencies.generate).toHaveBeenCalledOnce();
    expect(dependencies.persist).toHaveBeenCalledOnce();
  });
  it('does not generate a second provider request when persistence fails', async () => {
    dependencies.persist.mockRejectedValue(new Error('database error'));
    const data = form();
    data.set('profileId', '11111111-1111-4111-8111-111111111111');
    data.set('jobId', '22222222-2222-4222-8222-222222222222');
    await expect(analyzeJobAction(initialAiAnalysisActionState, data)).resolves.toMatchObject({
      status: 'error',
    });
    expect(dependencies.generate).toHaveBeenCalledOnce();
    expect(dependencies.persist).toHaveBeenCalledOnce();
  });
  it('returns the analysis just saved for the same input instead of calling Gemini again', async () => {
    const saved = {
      id: 'recent',
      createdAt: new Date(Date.now() - 5_000).toISOString(),
      inputFingerprint: 'fingerprint-now',
    };
    dependencies.latest.mockResolvedValue(saved);
    const data = form();
    data.set('profileId', '11111111-1111-4111-8111-111111111111');
    data.set('jobId', '22222222-2222-4222-8222-222222222222');
    await expect(analyzeJobAction(initialAiAnalysisActionState, data)).resolves.toEqual({
      status: 'success',
      analysis: saved,
    });
    expect(dependencies.generate).not.toHaveBeenCalled();
    expect(dependencies.persist).not.toHaveBeenCalled();
  });
  it.each([
    ['older than a minute', 90_000, 'fingerprint-now'],
    ['for a different input', 5_000, 'fingerprint-before'],
  ])('generates a new analysis when the saved one is %s', async (_, age, fingerprint) => {
    dependencies.latest.mockResolvedValue({
      id: 'old',
      createdAt: new Date(Date.now() - age).toISOString(),
      inputFingerprint: fingerprint,
    });
    const data = form();
    data.set('profileId', '11111111-1111-4111-8111-111111111111');
    data.set('jobId', '22222222-2222-4222-8222-222222222222');
    await expect(analyzeJobAction(initialAiAnalysisActionState, data)).resolves.toMatchObject({
      status: 'success',
      analysis: { id: 'analysis' },
    });
    expect(dependencies.generate).toHaveBeenCalledOnce();
  });
});
