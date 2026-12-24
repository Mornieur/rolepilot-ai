import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const dependencies = vi.hoisted(() => ({
  profile: vi.fn(),
  job: vi.fn(),
  save: vi.fn(),
  undo: vi.fn(),
  stage: vi.fn(),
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
  undoStatus: dependencies.undo,
  getApplicationStage: dependencies.stage,
}));
vi.mock('@/features/profiles/server/candidate-profiles', () => ({
  getCandidateProfileById: dependencies.profile,
}));
vi.mock('@/features/jobs/server/persisted-jobs', () => ({ getPersistedJobById: dependencies.job }));

import { saveJobStatusAction, undoJobStatusAction } from './actions';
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

describe('undo job status action', () => {
  beforeEach(() => {
    dependencies.profile.mockReset().mockResolvedValue({ id: profileId });
    dependencies.job.mockReset().mockResolvedValue({ id: jobId });
    dependencies.undo.mockReset().mockResolvedValue({ outcome: 'undone', status: 'new' });
    dependencies.stage.mockReset().mockResolvedValue(null);
    dependencies.ownership.mockReset().mockResolvedValue({ data: { user_id: profileId } });
  });
  const undo = (entries: Record<string, string>) =>
    undoJobStatusAction(initialJobStatusActionState, form({ profileId, jobId, ...entries }));

  it.each([
    ['saved', 'Removida dos salvos.'],
    ['ignored', 'Ignorar desfeito.'],
    ['rejected', '“Não tenho interesse” desfeito.'],
  ])(
    'reverts %s to no decision, conditioned on the decision the person saw',
    async (expected, message) => {
      await expect(undo({ expected })).resolves.toEqual({
        status: 'success',
        current: 'new',
        message,
      });
      expect(dependencies.undo).toHaveBeenCalledWith(profileId, jobId, expected);
    },
  );

  it('refuses invalid input and decisions that cannot be undone', async () => {
    for (const expected of ['new', 'other', ''])
      await expect(undo({ expected })).resolves.toMatchObject({ status: 'error' });
    await expect(
      undoJobStatusAction(
        initialJobStatusActionState,
        form({ profileId: 'x', jobId, expected: 'saved' }),
      ),
    ).resolves.toMatchObject({ status: 'error' });
    expect(dependencies.undo).not.toHaveBeenCalled();
  });

  it('refuses another person’s profile and jobs the profile cannot see', async () => {
    dependencies.ownership.mockResolvedValue({
      data: { user_id: '99999999-9999-4999-8999-999999999999' },
    });
    await expect(undo({ expected: 'saved' })).resolves.toMatchObject({ status: 'error' });
    dependencies.ownership.mockResolvedValue({ data: { user_id: profileId } });
    dependencies.job.mockResolvedValue({
      id: jobId,
      ownerProfileId: '33333333-3333-4333-8333-333333333333',
    });
    await expect(undo({ expected: 'saved' })).resolves.toMatchObject({ status: 'error' });
    expect(dependencies.undo).not.toHaveBeenCalled();
  });

  it('asks for confirmation before undoing an application that has tracking', async () => {
    dependencies.stage.mockResolvedValue('interview');
    await expect(undo({ expected: 'applied' })).resolves.toEqual({
      status: 'confirm',
      current: 'applied',
      applicationStage: 'interview',
    });
    expect(dependencies.undo).not.toHaveBeenCalled();

    await expect(undo({ expected: 'applied', confirmed: '1' })).resolves.toMatchObject({
      status: 'success',
      current: 'new',
      message: 'Marcação de candidatura desfeita.',
    });
    expect(dependencies.undo).toHaveBeenCalledWith(profileId, jobId, 'applied');
  });

  it('undoes an applied decision without tracking directly', async () => {
    await expect(undo({ expected: 'applied' })).resolves.toMatchObject({ status: 'success' });
    expect(dependencies.undo).toHaveBeenCalledOnce();
  });

  it('reports the current decision when it changed before the undo', async () => {
    dependencies.undo.mockResolvedValue({ outcome: 'changed', status: 'ignored' });
    await expect(undo({ expected: 'saved' })).resolves.toEqual({
      status: 'error',
      current: 'ignored',
      message: 'A decisão mudou antes deste pedido: agora está “Ignorada”. Nada foi desfeito.',
    });
  });

  it('keeps the decision when the database fails', async () => {
    dependencies.undo.mockRejectedValue(new Error('down'));
    await expect(undo({ expected: 'saved' })).resolves.toEqual({
      status: 'error',
      message: 'Não foi possível desfazer a decisão. Nada mudou.',
    });
  });
});
