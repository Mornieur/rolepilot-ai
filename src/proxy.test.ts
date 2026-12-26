import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { proxy } from './proxy';

describe('Supabase Auth access proxy', () => {
  it('redirects an unauthenticated app route to login without an HTTP Basic challenge', async () => {
    const response = await proxy(new NextRequest('https://rolepilot.example/jobs'));
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('https://rolepilot.example/login?next=%2Fjobs');
    expect(response.headers.get('www-authenticate')).toBeNull();
  });

  it('allows the login route without a Supabase session', async () => {
    const response = await proxy(new NextRequest('https://rolepilot.example/login'));

    expect(response.status).toBe(200);
    expect(response.headers.get('www-authenticate')).toBeNull();
  });

  it.each(['/forgot-password', '/reset-password'])(
    'allows the public password recovery route %s without a Supabase session',
    async (path) => {
      const response = await proxy(new NextRequest(`https://rolepilot.example${path}`));

      expect(response.status).toBe(200);
    },
  );

  it('allows an authenticated user without a Basic Authorization header', async () => {
    const response = await proxy(
      new NextRequest('https://rolepilot.example/jobs', {
        headers: { cookie: 'rolepilot-access-token=session' },
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('www-authenticate')).toBeNull();
  });

  it('does not apply user access protection to the separately authenticated scheduler route', async () => {
    const response = await proxy(
      new NextRequest('https://rolepilot.example/api/collection/scheduled'),
    );
    expect(response.status).toBe(200);
  });

  it('does not apply user access protection to the separately authenticated notification worker', async () => {
    const response = await proxy(
      new NextRequest('https://rolepilot.example/api/notifications/deliver'),
    );
    expect(response.status).toBe(200);
  });

  it('does not apply user access protection to the Telegram webhook, which checks its own secret', async () => {
    const response = await proxy(new NextRequest('https://rolepilot.example/api/telegram/webhook'));
    expect(response.status).toBe(200);
  });
});

describe('session renewal', () => {
  const token = (secondsFromNow: number) =>
    `h.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + secondsFromNow }))}.s`;
  const open = (accessToken: string, method = 'GET') =>
    proxy(
      new NextRequest('https://rolepilot.example/opportunities/1?profileId=2', {
        method,
        headers: {
          cookie: `rolepilot-access-token=${accessToken}; rolepilot-refresh-token=old-refresh`,
        },
      }),
    );
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://auth.example');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'public-key');
    vi.stubGlobal('fetch', fetchMock.mockReset());
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('renews an expired session for this request and for the browser', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ access_token: 'new-access', refresh_token: 'new-refresh' }),
    );
    const response = await open(token(-10));
    expect(response.status).toBe(200);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ refresh_token: 'old-refresh' });
    expect(response.headers.get('x-middleware-request-cookie')).toContain('new-access');
    expect(response.cookies.get('rolepilot-access-token')).toMatchObject({
      value: 'new-access',
      httpOnly: true,
      sameSite: 'lax',
    });
    expect(response.cookies.get('rolepilot-refresh-token')?.value).toBe('new-refresh');
  });

  it('does not call Supabase while the session is valid or the token is not one', async () => {
    await open(token(3600));
    await open('forged');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('goes to the login, and back to the same page, when the session has ended', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 400 }));
    const response = await open(token(-10));
    expect(response.headers.get('location')).toBe(
      'https://rolepilot.example/login?next=%2Fopportunities%2F1%3FprofileId%3D2',
    );
  });

  it('clears the refused session, so the login does not send the person back in a loop', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 400 }));
    const response = await open(token(30));
    expect(response.headers.get('location')).toContain('/login');
    for (const name of ['rolepilot-access-token', 'rolepilot-refresh-token'])
      expect(response.cookies.get(name)).toMatchObject({ value: '', path: '/' });
  });

  it('does not end the session when Supabase does not answer', async () => {
    fetchMock.mockRejectedValue(new Error('down'));
    const response = await open(token(-10));
    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie')).toBeNull();
  });
});
