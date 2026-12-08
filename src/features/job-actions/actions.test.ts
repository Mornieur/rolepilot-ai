import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const dependencies = vi.hoisted(() => ({
  profile: vi.fn(),
  job: vi.fn(),
  save: vi.fn(),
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
vi.mock('@/features/job-actions/server/job-statuses', () => ({
  JobStatusDataError: class JobStatusDataError extends Error {},
  saveStatus: dependencies.save,
}));
vi.mock('@/features/profiles/server/candidate-profiles', () => ({
  getCandidateProfileById: dependencies.profile,
}));
vi.mock('@/features/jobs/server/persisted-jobs', () => ({ getPersistedJobById: dependencies.job }));

import { saveJobStatusAction } from './actions';
import { initialJobStatusActionState } from './action-state';

const profileId = '11111111-1111-4111-8111-111111111111';
const jobId = '22222222-2222-4222-8222-222222222222';
const form = (entries: Record<string, string>) => {
  const result = new FormData();
  Object.entries(entries).forEach(([key, value]) => result.set(key, value));
  return result;
};

describe('save job status action', () => {
  beforeEach(() => {
    dependencies.profile.mockReset().mockResolvedValue({ id: profileId });
    dependencies.job.mockReset().mockResolvedValue({ id: jobId });
    dependencies.save.mockReset().mockResolvedValue({ status: 'saved', notes: null });
    dependencies.ownership.mockReset().mockResolvedValue({ data: { user_id: profileId } });
  });
  it('validates IDs and status without accepting full job or profile payloads', async () => {
    await expect(
      saveJobStatusAction(
        initialJobStatusActionState,
        form({ profileId: 'not-a-uuid', jobId, status: 'saved', profile: '{}', job: '{}' }),
      ),
    ).resolves.toMatchObject({ status: 'error' });
    expect(dependencies.save).not.toHaveBeenCalled();
  });
  it('checks profile and job existence and persists only the decision', async () => {
    await expect(
      saveJobStatusAction(
        initialJobStatusActionState,
        form({ profileId, jobId, status: 'saved', notes: '  keep  ' }),
      ),
    ).resolves.toMatchObject({ status: 'success', current: 'saved' });
    expect(dependencies.save).toHaveBeenCalledWith(profileId, jobId, 'saved', 'keep');
  });
  it('announces that an applied decision joins the tracking', async () => {
    dependencies.save.mockResolvedValue({ status: 'applied', notes: null });
    await expect(
      saveJobStatusAction(
        initialJobStatusActionState,
        form({ profileId, jobId, status: 'applied' }),
      ),
    ).resolves.toMatchObject({
      status: 'success',
      message: 'Candidatura incluída no acompanhamento.',
    });
  });
  it('does not save when the persisted profile or job does not exist', async () => {
    dependencies.job.mockResolvedValue(null);
    await expect(
      saveJobStatusAction(initialJobStatusActionState, form({ profileId, jobId, status: 'saved' })),
    ).resolves.toMatchObject({ status: 'error' });
    expect(dependencies.save).not.toHaveBeenCalled();
  });
  it.each(['saved', 'ignored', 'applied'])(
    'records %s on a manual job owned by the same profile',
    async (status) => {
      dependencies.job.mockResolvedValue({ id: jobId, ownerProfileId: profileId });
      dependencies.save.mockResolvedValue({ status, notes: null });
      await expect(
        saveJobStatusAction(initialJobStatusActionState, form({ profileId, jobId, status })),
      ).resolves.toMatchObject({ status: 'success', current: status });
      expect(dependencies.save).toHaveBeenCalledWith(profileId, jobId, status, undefined);
    },
  );
  it('refuses a decision on a manual job captured by another profile', async () => {
    dependencies.job.mockResolvedValue({
      id: jobId,
      ownerProfileId: '33333333-3333-4333-8333-333333333333',
    });
    await expect(
      saveJobStatusAction(initialJobStatusActionState, form({ profileId, jobId, status: 'saved' })),
    ).resolves.toMatchObject({ status: 'error' });
    expect(dependencies.save).not.toHaveBeenCalled();
  });
});
