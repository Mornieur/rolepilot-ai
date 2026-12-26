import { NextResponse, type NextRequest } from 'next/server';

import {
  accessTokenCookie,
  refreshTokenCookie,
  sessionCookieOptions,
} from '@/features/auth/session-cookies';

const REFRESH_TIMEOUT_MS = 5_000;
/** Renewed a little early, so it does not expire while the page is being rendered. */
const REFRESH_MARGIN_S = 60;

const separatelyAuthenticated = [
  '/api/collection/scheduled',
  '/api/notifications/deliver',
  '/api/telegram/webhook',
];
const publicPages = ['/login', '/forgot-password', '/reset-password'];

/** Only decides when to renew; Supabase Auth is what validates the token on every request. */
function hasExpired(token: string) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { exp } = JSON.parse(atob(payload)) as { exp?: unknown };
    return typeof exp === 'number' && exp - REFRESH_MARGIN_S <= Date.now() / 1000;
  } catch {
    return false;
  }
}

type Session = { access_token: string; refresh_token: string };

/** The new session, "ended" when Supabase refuses the refresh token, or null if it did not answer. */
async function renewSession(refreshToken: string): Promise<Session | 'ended' | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  try {
    const response = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { apikey: key, 'content-type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: 'no-store',
      signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS),
    });
    if ([400, 401, 403].includes(response.status)) return 'ended';
    if (!response.ok) return null;
    const session = (await response.json()) as Partial<Session>;
    return session.access_token && session.refresh_token ? (session as Session) : null;
  } catch {
    return null;
  }
}

function toLogin(request: NextRequest) {
  const login = new URL('/login', request.url);
  const { pathname, search } = request.nextUrl;
  if (request.method === 'GET' && pathname !== '/')
    login.searchParams.set('next', `${pathname}${search}`);
  return NextResponse.redirect(login);
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (separatelyAuthenticated.includes(pathname) || publicPages.includes(pathname))
    return NextResponse.next();
  const accessToken = request.cookies.get(accessTokenCookie)?.value;
  if (!accessToken) return toLogin(request);
  const refreshToken = request.cookies.get(refreshTokenCookie)?.value;
  if (!refreshToken || !hasExpired(accessToken)) return NextResponse.next();

  const session = await renewSession(refreshToken);
  if (session === 'ended' && request.method === 'GET') {
    // Without this, a token still valid for some seconds would make the login send the person back.
    const response = toLogin(request);
    response.cookies.delete(accessTokenCookie);
    response.cookies.delete(refreshTokenCookie);
    return response;
  }
  if (!session || session === 'ended') return NextResponse.next();
  // The page rendered by this same request must already see the new session.
  request.cookies.set(accessTokenCookie, session.access_token);
  request.cookies.set(refreshTokenCookie, session.refresh_token);
  const response = NextResponse.next({ request: { headers: request.headers } });
  response.cookies.set(accessTokenCookie, session.access_token, sessionCookieOptions());
  response.cookies.set(refreshTokenCookie, session.refresh_token, sessionCookieOptions());
  return response;
}

export const config = {
  matcher: [
    '/((?!api/collection/scheduled|api/notifications/deliver|api/telegram/webhook|_next/static|_next/image|icon.svg).*)',
  ],
};
