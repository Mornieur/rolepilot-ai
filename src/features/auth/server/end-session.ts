import 'server-only';

import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

import {
  accessTokenCookie,
  clearAuthSession,
  refreshTokenCookie,
} from '@/features/auth/server/auth';

const REVOKE_TIMEOUT_MS = 5_000;

/**
 * Ends this device's session in Supabase Auth, so a copied cookie stops working, then clears the
 * cookies. Other devices stay signed in. The cookies are cleared even when Supabase fails.
 */
export async function endAuthSession() {
  const store = await cookies();
  try {
    await revokeSession(store.get(accessTokenCookie)?.value, store.get(refreshTokenCookie)?.value);
  } catch {
    // Never log the error itself: it may carry request details.
    console.warn('Sign-out: the session could not be revoked in Supabase Auth.');
  }
  await clearAuthSession();
}

async function revokeSession(accessToken?: string, refreshToken?: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if ((!accessToken && !refreshToken) || !url || !publishableKey) return;
  const signal = AbortSignal.timeout(REVOKE_TIMEOUT_MS);
  const { auth } = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, signal }) },
  });
  if (accessToken) {
    const { error } = await auth.admin.signOut(accessToken, 'local');
    if (!error) return;
    // 401/403: the access token expired, but the refresh token can still open the session.
    if (error.status !== 401 && error.status !== 403) throw error;
  }
  if (!refreshToken) return;
  const { data, error } = await auth.refreshSession({ refresh_token: refreshToken });
  if (error) {
    // 4xx: Supabase no longer accepts the refresh token, so there is nothing left to revoke.
    if (error.status && error.status >= 400 && error.status < 500 && error.status !== 429) return;
    throw error;
  }
  if (!data.session) return;
  const revoked = await auth.admin.signOut(data.session.access_token, 'local');
  if (revoked.error) throw revoked.error;
}
