import { beforeEach, describe, expect, it, vi } from 'vitest';

const deps = vi.hoisted(() => ({
  user: vi.fn(),
  profiles: vi.fn(),
  save: vi.fn(),
}));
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
vi.mock('@/features/manual-jobs/server/manual-jobs', () => ({
  saveManualJob: deps.save,
  ManualJobDataError: class ManualJobDataError extends Error {},
}));

import { AuthenticationRequiredError } from '@/features/auth/server/auth';
import { saveManualJobAction } from './actions';

const ownProfile = '11111111-1111-4111-8111-111111111111';
const otherProfile = '22222222-2222-4222-8222-222222222222';
const form = (overrides: Record<string, string> = {}) => {
  const data = new FormData();
  const values = {
    profileId: ownProfile,
    url: 'https://br.indeed.com/viewjob?jk=0123456789abcdef',
    title: 'Front-end',
    companyName: 'Acme',
    location: '',
    workModel: '',
    description: 'Vaga de front-end com React e TypeScript.',
    ...overrides,
  };
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

describe('saveManualJobAction', () => {
  beforeEach(() => {
    deps.user.mockReset().mockResolvedValue({ id: 'user-1', role: 'user' });
    deps.profiles.mockReset().mockResolvedValue([{ id: ownProfile, name: 'Maria' }]);
    deps.save.mockReset().mockResolvedValue({ status: 'created', job: { id: 'job-1' } });
  });

  it('saves a job for a profile the user owns', async () => {
    const state = await saveManualJobAction({ status: 'idle' }, form());
    expect(state).toMatchObject({ status: 'success', outcome: 'created', jobId: 'job-1' });
    expect(deps.save).toHaveBeenCalledWith(
      expect.objectContaining({
        profileId: ownProfile,
        source: expect.objectContaining({ platform: 'indeed', externalId: '0123456789abcdef' }),
      }),
    );
  });

  it('refuses another person’s profile without saving', async () => {
    const state = await saveManualJobAction({ status: 'idle' }, form({ profileId: otherProfile }));
    expect(state).toEqual({ status: 'error', message: 'Perfil indisponível.' });
    expect(deps.save).not.toHaveBeenCalled();
  });

  it('returns field errors for a link without a job id', async () => {
    const state = await saveManualJobAction(
      { status: 'idle' },
      form({ url: 'https://www.linkedin.com/jobs/search/?keywords=react' }),
    );
    expect(state.status).toBe('error');
    expect(state.fieldErrors?.url?.[0]).toMatch(/link direto/);
    expect(deps.save).not.toHaveBeenCalled();
  });

  it('reports a resubmitted link as an update', async () => {
    deps.save.mockResolvedValueOnce({ status: 'updated', job: { id: 'job-1' } });
    const state = await saveManualJobAction({ status: 'idle' }, form());
    expect(state).toMatchObject({ status: 'success', outcome: 'updated' });
    expect(state.message).toMatch(/já estava registrada/);
  });

  it('requires a session', async () => {
    deps.user.mockRejectedValueOnce(new AuthenticationRequiredError());
    const state = await saveManualJobAction({ status: 'idle' }, form());
    expect(state).toEqual({ status: 'error', message: 'Autenticação necessária.' });
    expect(deps.save).not.toHaveBeenCalled();
  });
});
