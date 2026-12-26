import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const dependencies = vi.hoisted(() => ({ profiles: vi.fn(), job: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/features/auth/server/auth', () => ({
  requirePageUser: vi.fn().mockResolvedValue({ id: 'admin-1', role: 'admin' }),
}));
vi.mock('@/features/profiles/server/load-profiles', () => ({
  loadCandidateProfiles: dependencies.profiles,
}));
vi.mock('@/features/jobs/server/persisted-jobs', async (original) => ({
  ...(await original<object>()),
  getPersistedJobById: dependencies.job,
}));

import OpportunityPage from './page';

const open = async () =>
  render(
    await OpportunityPage({
      params: Promise.resolve({ jobId: 'job-1' }),
      searchParams: Promise.resolve({}),
    }),
  );

describe('OpportunityPage without a profile in the address', () => {
  it('asks which profile to use instead of taking the first one, possibly of someone else', async () => {
    dependencies.profiles.mockResolvedValue({
      profiles: [
        { id: 'other', name: 'Perfil de outra pessoa' },
        { id: 'mine', name: 'Meu perfil' },
      ],
      error: null,
    });
    await open();
    expect(screen.getByRole('link', { name: 'Meu perfil' })).toHaveAttribute(
      'href',
      '/opportunities/job-1?profileId=mine',
    );
    expect(dependencies.job).not.toHaveBeenCalled();
  });

  it('leads a person without profiles to create one', async () => {
    dependencies.profiles.mockResolvedValue({ profiles: [], error: null });
    await open();
    expect(screen.getByRole('link', { name: 'Criar perfil' })).toHaveAttribute('href', '/profiles');
  });
});
