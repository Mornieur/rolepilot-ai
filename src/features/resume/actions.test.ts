import { beforeEach, describe, expect, it, vi } from 'vitest';

const deps = vi.hoisted(() => ({ user: vi.fn(), profiles: vi.fn(), save: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/features/auth/server/auth', () => ({
  requireCurrentUser: deps.user,
  AuthenticationRequiredError: class AuthenticationRequiredError extends Error {
    constructor() {
      super('Autenticação necessária.');
    }
  },
}));
vi.mock('@/features/profiles/server/candidate-profiles', () => ({
  listCandidateProfilesForUser: deps.profiles,
}));
vi.mock('@/features/resume/server/resumes', () => ({
  saveResume: deps.save,
  ResumeDataError: class ResumeDataError extends Error {},
}));

import { AuthenticationRequiredError } from '@/features/auth/server/auth';
import { saveResumeAction } from './actions';

const own = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const content = '# Experiência\n- Ação Digital: liderança técnica em React e acessibilidade.';
const form = (overrides: Record<string, string> = {}) => {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    profileId: own,
    content,
    source: 'pdf',
    confirmed: 'true',
    ...overrides,
  }))
    data.set(key, value);
  return data;
};

describe('saveResumeAction', () => {
  beforeEach(() => {
    deps.user.mockReset().mockResolvedValue({ id: 'user-1', role: 'user' });
    deps.profiles.mockReset().mockResolvedValue([{ id: own, name: 'Maria' }]);
    deps.save
      .mockReset()
      .mockResolvedValue({ profileId: own, content, source: 'pdf', updatedAt: 'now' });
  });

  it('saves the confirmed text for a profile the user owns', async () => {
    await expect(saveResumeAction({ status: 'idle' }, form())).resolves.toMatchObject({
      status: 'success',
      content,
    });
    expect(deps.save).toHaveBeenCalledWith({
      profileId: own,
      content,
      source: 'pdf',
      confirmed: true,
    });
  });

  it('refuses another account profile without saving', async () => {
    await expect(saveResumeAction({ status: 'idle' }, form({ profileId: other }))).resolves.toEqual(
      { status: 'error', message: 'Perfil indisponível.' },
    );
    expect(deps.save).not.toHaveBeenCalled();
  });

  it('revalidates on the server: unconfirmed, too short, too long or unknown source', async () => {
    for (const overrides of <Record<string, string>[]>[
      { confirmed: 'false' },
      { content: 'curto' },
      { content: 'Texto com caractere nulo \u0000 no meio do currículo.' },
      { content: 'a'.repeat(30_001) },
      { source: 'docx' },
    ]) {
      const state = await saveResumeAction({ status: 'idle' }, form(overrides));
      expect(state.status).toBe('error');
      expect(state.fieldErrors).toBeDefined();
    }
    expect(deps.save).not.toHaveBeenCalled();
  });

  it('requires a session', async () => {
    deps.user.mockRejectedValueOnce(new AuthenticationRequiredError());
    await expect(saveResumeAction({ status: 'idle' }, form())).resolves.toEqual({
      status: 'error',
      message: 'Autenticação necessária.',
    });
    expect(deps.save).not.toHaveBeenCalled();
  });
});
