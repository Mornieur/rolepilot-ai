import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const deps = vi.hoisted(() => ({ token: undefined as string | undefined, createClient: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === 'rolepilot-access-token' && deps.token ? { value: deps.token } : undefined,
  }),
}));
vi.mock('@supabase/supabase-js', () => ({ createClient: deps.createClient }));

import { AuthenticationRequiredError } from './auth';
import { getSupabaseUserClient } from './user-client';

describe('getSupabaseUserClient', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'publishable');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-must-not-be-used');
    deps.createClient.mockReset().mockReturnValue({});
    deps.token = undefined;
  });
  afterEach(() => vi.unstubAllEnvs());

  it('acts as the signed-in person: publishable key plus their token, never the service role', async () => {
    deps.token = 'person-token';
    await getSupabaseUserClient();
    expect(deps.createClient).toHaveBeenCalledWith(
      'http://127.0.0.1:54321',
      'publishable',
      expect.objectContaining({
        global: { headers: { Authorization: 'Bearer person-token' } },
      }),
    );
    expect(JSON.stringify(deps.createClient.mock.calls)).not.toContain('service-role');
  });

  it('refuses to build a client without a session', async () => {
    await expect(getSupabaseUserClient()).rejects.toBeInstanceOf(AuthenticationRequiredError);
    expect(deps.createClient).not.toHaveBeenCalled();
  });
});
