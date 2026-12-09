import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { PersistedJob } from '@/types/domain';

const deps = vi.hoisted(() => ({
  user: vi.fn(),
  jobs: vi.fn(),
  row: vi.fn(),
  writes: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/features/auth/server/auth', () => ({
  AuthenticationRequiredError: class AuthenticationRequiredError extends Error {},
  requireCurrentUser: deps.user,
}));
vi.mock('@/features/auth/server/user-client', () => ({
  // The session client: RLS returns no row for another person's profile.
  getSupabaseUserClient: async () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: deps.row }) }),
      insert: deps.writes,
      update: deps.writes,
      upsert: deps.writes,
      delete: deps.writes,
    }),
  }),
}));
vi.mock('@/features/jobs/server/persisted-jobs', () => ({ listPersistedJobs: deps.jobs }));

import { previewProfileImpactAction } from './impact-actions';

const profileId = '11111111-1111-4111-8111-111111111111';
const savedRow = {
  id: profileId,
  name: 'Saved',
  desired_roles: ['Frontend Engineer'],
  accepted_seniorities: ['senior'],
  required_skills: ['React'],
  preferred_skills: [],
  excluded_skills: [],
  accepted_work_models: ['remote'],
  locations: ['Brazil'],
  seniority_blocking: false,
  remote_scope: 'any',
  required_coverage_percent: 50,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

function job(id: string, location: string, isActive = true): PersistedJob {
  return {
    id,
    provider: 'greenhouse',
    targetCompanyId: 'company',
    externalId: id,
    title: 'Senior Frontend Engineer',
    location,
    descriptionText: 'React and TypeScript.',
    originalUrl: `https://example.test/${id}`,
    sourceUpdatedAt: null,
    language: 'en',
    departments: [],
    offices: [],
    firstSeenAt: '2026-07-01T00:00:00.000Z',
    lastSeenAt: '2026-07-02T00:00:00.000Z',
    createdAt: '2026-07-01T00:00:00.000Z',
    updatedAt: '2026-07-02T00:00:00.000Z',
    isActive,
  };
}

function form(overrides: Record<string, string> = {}) {
  const data = new FormData();
  const fields: Record<string, string> = {
    id: profileId,
    name: 'Saved',
    desiredRoles: 'Frontend Engineer',
    requiredSkills: 'React',
    locations: 'Brazil',
    remoteScope: 'brazil',
    ...overrides,
  };
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  data.append('acceptedSeniorities', 'senior');
  data.append('acceptedWorkModels', 'remote');
  return data;
}

describe('previewProfileImpactAction', () => {
  beforeEach(() => {
    for (const fn of Object.values(deps)) fn.mockReset();
    deps.user.mockResolvedValue({ id: 'user-1', role: 'user' });
    deps.row.mockResolvedValue({ data: savedRow, error: null });
    deps.jobs.mockResolvedValue([
      job('br', 'Remote - Brazil'),
      job('us', 'Remote - United States'),
      job('closed', 'Remote - Brazil', false),
    ]);
  });

  it('compares the unsaved filters with the saved profile over active jobs, without writing', async () => {
    const state = await previewProfileImpactAction({ status: 'idle' }, form());
    expect(state).toMatchObject({
      status: 'success',
      impact: {
        activeJobs: 2,
        currentCompatible: 2,
        draftCompatible: 1,
        newlyCompatible: 0,
        noLongerCompatible: 1,
        discardReasons: [{ label: 'Remoto restrito a outro país', count: 1 }],
      },
    });
    expect(deps.jobs).toHaveBeenCalledWith(expect.objectContaining({ profileId }));
    expect(deps.writes).not.toHaveBeenCalled();
  });

  it('does not reveal another person profile (RLS returns no row)', async () => {
    deps.row.mockResolvedValue({ data: null, error: null });
    const state = await previewProfileImpactAction({ status: 'idle' }, form());
    expect(state).toEqual({ status: 'error', message: 'Perfil indisponível.' });
    expect(deps.jobs).not.toHaveBeenCalled();
  });

  it('for a new profile, uses only the shared jobs and has nothing to compare', async () => {
    const data = form();
    data.delete('id');
    const state = await previewProfileImpactAction({ status: 'idle' }, data);
    expect(deps.jobs).toHaveBeenCalledWith(expect.objectContaining({ profileId: undefined }));
    expect(state.impact).toMatchObject({ currentCompatible: null, draftCompatible: 1 });
  });

  it('returns the field errors instead of calculating with an invalid form', async () => {
    const state = await previewProfileImpactAction(
      { status: 'idle' },
      form({ requiredCoveragePercent: '150' }),
    );
    expect(state.status).toBe('error');
    expect(state.fieldErrors?.requiredCoveragePercent?.[0]).toBe('Use um número de 0 a 100.');
    expect(deps.jobs).not.toHaveBeenCalled();
  });
});
