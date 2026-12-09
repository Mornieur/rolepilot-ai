import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ or: vi.fn(), is: vi.fn(), eq: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('@/features/profiles/server/supabase', () => ({
  getSupabaseServerClient: () => {
    const chain = {
      select: () => chain,
      order: () => chain,
      range: () => Promise.resolve({ data: [], error: null }),
      then: (resolve: (value: unknown) => unknown) => resolve({ data: [], error: null }),
      or: (filter: string) => {
        calls.or(filter);
        return chain;
      },
      is: (column: string, value: unknown) => {
        calls.is(column, value);
        return chain;
      },
      eq: (column: string, value: unknown) => {
        calls.eq(column, value);
        return chain;
      },
    };
    return { from: () => chain };
  },
}));

import { listManualJobsForProfile, listPersistedJobs } from './persisted-jobs';

const profileId = '11111111-1111-4111-8111-111111111111';

describe('persisted job visibility', () => {
  beforeEach(() => {
    calls.or.mockReset();
    calls.is.mockReset();
    calls.eq.mockReset();
  });

  it('lists only shared collected jobs without a profile', async () => {
    await listPersistedJobs();
    expect(calls.is).toHaveBeenCalledWith('owner_profile_id', null);
    expect(calls.or).not.toHaveBeenCalled();
  });

  it('adds only the requested profile manual jobs', async () => {
    await listPersistedJobs({ profileId });
    expect(calls.or).toHaveBeenCalledWith(
      `owner_profile_id.is.null,owner_profile_id.eq.${profileId}`,
    );
  });

  it('rejects a profile id that could alter the filter expression', async () => {
    await expect(
      listPersistedJobs({ profileId: `${profileId},owner_profile_id.not.is.null` }),
    ).rejects.toThrow();
    await expect(listPersistedJobs({ profileId: '' })).rejects.toThrow();
    await expect(listManualJobsForProfile('x')).rejects.toThrow();
    expect(calls.or).not.toHaveBeenCalled();
  });
});
