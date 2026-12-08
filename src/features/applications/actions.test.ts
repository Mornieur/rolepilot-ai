import { beforeEach, describe, expect, it, vi } from 'vitest';

const deps = vi.hoisted(() => ({
  user: vi.fn(),
  profiles: vi.fn(),
  job: vi.fn(),
  change: vi.fn(),
  undo: vi.fn(),
  notes: vi.fn(),
  get: vi.fn(),
  revalidate: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: deps.revalidate }));
vi.mock('@/features/auth/server/auth', () => ({
  requireCurrentUser: deps.user,
  AuthenticationRequiredError: class extends Error {},
}));
vi.mock('@/features/profiles/server/candidate-profiles', () => ({
  listCandidateProfilesForUser: deps.profiles,
}));
vi.mock('@/features/jobs/server/persisted-jobs', () => ({ getPersistedJobById: deps.job }));
vi.mock('@/features/applications/server/applications', () => ({
  ApplicationTrackingDataError: class extends Error {},
  changeApplicationStage: deps.change,
  undoApplicationStage: deps.undo,
  saveApplicationNotes: deps.notes,
  getTrackedApplication: deps.get,
}));

import {
  changeApplicationStageAction,
  saveApplicationNotesAction,
  undoApplicationStageAction,
} from './actions';

const own = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const job = '33333333-3333-4333-8333-333333333333';
const requestId = '44444444-4444-4444-8444-444444444444';
const events = [
  { id: 'e1', kind: 'created', fromStage: null, toStage: 'applied', createdAt: '2026-12-07' },
];
const tracked = (stage = 'interview', canUndo = true) => ({ stage, events, canUndo, notes: 'n' });

const form = (overrides: Record<string, string> = {}) => {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    profileId: own,
    jobId: job,
    stage: 'interview',
    expectedStage: 'applied',
    requestId,
    notes: 'minhas notas',
    ...overrides,
  }))
    data.set(key, value);
  return data;
};
const idle = { status: 'idle' } as const;

beforeEach(() => {
  for (const fn of Object.values(deps)) fn.mockReset();
  deps.user.mockResolvedValue({ id: 'user-1', role: 'user' });
  deps.profiles.mockResolvedValue([{ id: own }]);
  deps.job.mockResolvedValue({ id: job, ownerProfileId: null });
  deps.change.mockResolvedValue({ outcome: 'changed', stage: 'interview' });
  deps.undo.mockResolvedValue({ outcome: 'undone', stage: 'applied' });
  deps.notes.mockResolvedValue('minhas notas');
  deps.get.mockResolvedValue(tracked());
});

describe('changeApplicationStageAction', () => {
  it('changes the stage and returns the persisted state', async () => {
    await expect(changeApplicationStageAction(idle, form())).resolves.toEqual({
      status: 'success',
      message: 'Etapa atualizada.',
      stage: 'interview',
      events,
      canUndo: true,
    });
    expect(deps.change).toHaveBeenCalledWith(own, job, 'interview', 'applied', requestId);
    expect(deps.revalidate).toHaveBeenCalledWith('/applications');
  });

  it('refuses a profile that belongs to another account', async () => {
    await expect(changeApplicationStageAction(idle, form({ profileId: other }))).resolves.toEqual({
      status: 'error',
      message: 'Candidatura não encontrada.',
    });
    expect(deps.change).not.toHaveBeenCalled();
  });

  it('refuses a manual job captured by another profile', async () => {
    deps.job.mockResolvedValue({ id: job, ownerProfileId: other });
    await expect(changeApplicationStageAction(idle, form())).resolves.toMatchObject({
      status: 'error',
      message: 'Candidatura não encontrada.',
    });
    expect(deps.change).not.toHaveBeenCalled();
  });

  it('refuses an unknown job', async () => {
    deps.job.mockResolvedValue(null);
    await expect(changeApplicationStageAction(idle, form())).resolves.toMatchObject({
      status: 'error',
    });
    expect(deps.change).not.toHaveBeenCalled();
  });

  it('rejects an invalid stage before touching the database', async () => {
    await expect(changeApplicationStageAction(idle, form({ stage: 'hired' }))).resolves.toEqual({
      status: 'error',
      message: 'Não foi possível salvar. Tente novamente.',
    });
    expect(deps.change).not.toHaveBeenCalled();
  });

  it('reports a conflict with the current stored state', async () => {
    deps.change.mockResolvedValue({ outcome: 'conflict', stage: 'offer' });
    deps.get.mockResolvedValue(tracked('offer'));
    await expect(changeApplicationStageAction(idle, form())).resolves.toMatchObject({
      status: 'error',
      message: 'A etapa mudou em outra aba. Mostramos a versão atual.',
      stage: 'offer',
      events,
      canUndo: true,
    });
    expect(deps.revalidate).not.toHaveBeenCalled();
  });

  it('returns the stored state for a resubmitted request', async () => {
    deps.change.mockResolvedValue({ outcome: 'duplicate', stage: 'interview' });
    await expect(changeApplicationStageAction(idle, form())).resolves.toMatchObject({
      status: 'success',
      stage: 'interview',
    });
    expect(deps.change).toHaveBeenCalledTimes(1);
  });

  it('reports a missing application', async () => {
    deps.change.mockResolvedValue({ outcome: 'not_found', stage: null });
    await expect(changeApplicationStageAction(idle, form())).resolves.toEqual({
      status: 'error',
      message: 'Candidatura não encontrada.',
    });
  });

  it('returns a generic message when the data layer fails', async () => {
    deps.change.mockRejectedValue(new Error('connection string leaked'));
    await expect(changeApplicationStageAction(idle, form())).resolves.toEqual({
      status: 'error',
      message: 'Não foi possível salvar. Tente novamente.',
    });
  });
});

describe('undoApplicationStageAction', () => {
  it('reverts the last change', async () => {
    deps.get.mockResolvedValue(tracked('applied', false));
    await expect(
      undoApplicationStageAction(idle, form({ expectedStage: 'interview' })),
    ).resolves.toMatchObject({
      status: 'success',
      message: 'Última mudança desfeita.',
      stage: 'applied',
      canUndo: false,
    });
    expect(deps.undo).toHaveBeenCalledWith(own, job, 'interview', requestId);
  });

  it('says so when there is nothing to undo', async () => {
    deps.undo.mockResolvedValue({ outcome: 'nothing_to_undo', stage: 'applied' });
    deps.get.mockResolvedValue(tracked('applied', false));
    await expect(undoApplicationStageAction(idle, form())).resolves.toMatchObject({
      status: 'error',
      message: 'Não há mudança para desfazer.',
      stage: 'applied',
    });
  });

  it('refuses another account', async () => {
    await expect(undoApplicationStageAction(idle, form({ profileId: other }))).resolves.toEqual({
      status: 'error',
      message: 'Candidatura não encontrada.',
    });
    expect(deps.undo).not.toHaveBeenCalled();
  });
});

describe('saveApplicationNotesAction', () => {
  it('saves the notes and returns the stored text', async () => {
    await expect(saveApplicationNotesAction(idle, form())).resolves.toEqual({
      status: 'success',
      message: 'Notas salvas.',
      notes: 'minhas notas',
    });
    expect(deps.notes).toHaveBeenCalledWith(own, job, 'minhas notas');
    expect(deps.revalidate).toHaveBeenCalledWith('/applications');
  });

  it('rejects notes above the limit without saving', async () => {
    const result = await saveApplicationNotesAction(idle, form({ notes: 'x'.repeat(2001) }));
    expect(result.status).toBe('error');
    expect(result.message).toContain('2.000');
    expect(deps.notes).not.toHaveBeenCalled();
  });

  it('refuses another account and a job of another profile', async () => {
    await expect(
      saveApplicationNotesAction(idle, form({ profileId: other })),
    ).resolves.toMatchObject({
      message: 'Candidatura não encontrada.',
    });
    deps.job.mockResolvedValue({ id: job, ownerProfileId: other });
    await expect(saveApplicationNotesAction(idle, form())).resolves.toMatchObject({
      message: 'Candidatura não encontrada.',
    });
    expect(deps.notes).not.toHaveBeenCalled();
  });

  it('does not save notes for a job without an application', async () => {
    deps.get.mockResolvedValue(null);
    await expect(saveApplicationNotesAction(idle, form())).resolves.toMatchObject({
      message: 'Candidatura não encontrada.',
    });
    expect(deps.notes).not.toHaveBeenCalled();
  });

  it('returns a generic message on failure, without echoing the notes', async () => {
    deps.notes.mockRejectedValue(new Error('boom'));
    const result = await saveApplicationNotesAction(idle, form());
    expect(result).toEqual({
      status: 'error',
      message: 'Não foi possível salvar. Tente novamente.',
    });
  });
});
