// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const deps = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  signOut: vi.fn(),
  refreshSession: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (deps.cookies.has(name) ? { value: deps.cookies.get(name) } : undefined),
    delete: (name: string) => deps.cookies.delete(name),
  }),
}));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: { admin: { signOut: deps.signOut }, refreshSession: deps.refreshSession },
  }),
}));

import { endAuthSession } from './end-session';

describe('endAuthSession', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'publishable');
    deps.cookies.clear();
    deps.cookies.set('rolepilot-access-token', 'access-secret');
    deps.cookies.set('rolepilot-refresh-token', 'refresh-secret');
    deps.signOut.mockReset().mockResolvedValue({ data: null, error: null });
    deps.refreshSession.mockReset();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('revokes only this device session and clears the cookies', async () => {
    await endAuthSession();
    expect(deps.signOut.mock.calls).toEqual([['access-secret', 'local']]);
    expect(deps.refreshSession).not.toHaveBeenCalled();
    expect(deps.cookies.size).toBe(0);
  });

  it('revokes through the refresh token when the access token expired', async () => {
    deps.signOut.mockResolvedValueOnce({ data: null, error: { status: 403 } });
    deps.refreshSession.mockResolvedValue({
      data: { session: { access_token: 'renewed' } },
      error: null,
    });
    await endAuthSession();
    expect(deps.refreshSession).toHaveBeenCalledWith({ refresh_token: 'refresh-secret' });
    expect(deps.signOut).toHaveBeenLastCalledWith('renewed', 'local');
    expect(deps.cookies.size).toBe(0);
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('treats an already ended session as signed out', async () => {
    deps.signOut.mockResolvedValue({ data: null, error: { status: 403 } });
    deps.refreshSession.mockResolvedValue({ data: { session: null }, error: { status: 400 } });
    await endAuthSession();
    expect(deps.cookies.size).toBe(0);
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('still signs out here when Supabase fails, and logs no token', async () => {
    deps.signOut.mockRejectedValue(new Error('failed for access-secret'));
    await endAuthSession();
    expect(deps.cookies.size).toBe(0);
    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(vi.mocked(console.warn).mock.calls.flat().join(' ')).not.toMatch(/secret/);
  });

  it('calls nothing without a session', async () => {
    deps.cookies.clear();
    await endAuthSession();
    expect(deps.signOut).not.toHaveBeenCalled();
  });
});
