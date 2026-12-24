import { beforeEach, describe, expect, it, vi } from 'vitest';

const deps = vi.hoisted(() => ({
  user: vi.fn(),
  profiles: vi.fn(),
  job: vi.fn(),
  save: vi.fn(),
  generate: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/features/auth/server/auth', () => ({
  requireCurrentUser: deps.user,
  AuthenticationRequiredError: class extends Error {},
}));
vi.mock('@/features/profiles/server/candidate-profiles', () => ({
  listCandidateProfilesForUser: deps.profiles,
}));
vi.mock('@/features/jobs/server/persisted-jobs', () => ({ getPersistedJobById: deps.job }));
vi.mock('@/features/companies/server/target-companies', () => ({ getTargetCompanyById: vi.fn() }));
vi.mock('@/features/resume/server/resumes', () => ({
  getResume: vi.fn(),
  ResumeDataError: class extends Error {},
}));
vi.mock('@/features/application-kit/server/generate-kit', () => ({
  generateApplicationKit: deps.generate,
  ApplicationKitError: class extends Error {},
}));
vi.mock('@/features/application-kit/server/kits', () => ({
  saveKitResumeEdit: deps.save,
  ApplicationKitDataError: class extends Error {},
  DuplicateKitRequestError: class extends Error {},
}));

import { saveKitResumeAction } from './actions';

const own = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const jobId = '33333333-3333-4333-8333-333333333333';
const kitId = '44444444-4444-4444-8444-444444444444';
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries({ kitId, jobId, profileId: own, ...values }))
    data.set(key, value);
  return data;
};
const content = '# Experiência\n- Texto revisado pela pessoa.';
const save = (values: Record<string, string>) =>
  saveKitResumeAction({ status: 'idle' }, form(values));

describe('saveKitResumeAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    deps.user.mockResolvedValue({ id: 'user', role: 'user' });
    deps.profiles.mockResolvedValue([{ id: own }]);
    deps.job.mockResolvedValue({ id: jobId, ownerProfileId: null });
    deps.save.mockResolvedValue({ id: kitId });
  });

  it('saves the edit and restores the generated text without calling Gemini', async () => {
    expect(await save({ content })).toMatchObject({ status: 'success' });
    expect(deps.save).toHaveBeenLastCalledWith(kitId, own, jobId, content);
    expect(await save({ restore: '1' })).toMatchObject({ status: 'success' });
    expect(deps.save).toHaveBeenLastCalledWith(kitId, own, jobId, null);
    expect(deps.generate).not.toHaveBeenCalled();
  });

  it('writes nothing for another person’s profile, a hidden job or invalid text', async () => {
    expect(await save({ content, profileId: other })).toMatchObject({ status: 'error' });
    deps.job.mockResolvedValueOnce({ id: jobId, ownerProfileId: other });
    expect(await save({ content })).toMatchObject({ status: 'error' });
    expect(await save({ content: 'curto' })).toMatchObject({ status: 'error' });
    expect(await save({})).toMatchObject({ status: 'error' });
    expect(deps.save).not.toHaveBeenCalled();
  });

  it('reports a kit that does not belong to the profile and job', async () => {
    deps.save.mockResolvedValue(null);
    expect(await save({ content })).toMatchObject({ status: 'error' });
  });
});
