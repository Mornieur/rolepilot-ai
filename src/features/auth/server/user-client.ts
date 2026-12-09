import 'server-only';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

import { AuthenticationRequiredError, accessTokenCookie } from '@/features/auth/server/auth';
import { SupabaseConfigurationError } from '@/features/profiles/server/supabase';
import type { Database } from '@/features/profiles/types/database';

export type DataClient = SupabaseClient<Database>;

/**
 * A Supabase client that acts as the signed-in person: the publishable key plus their access
 * token, so PostgREST applies the row-level security policies (`*_owned`, `jobs_select_visible`).
 * Use it for reads made on the person's behalf. The service-role client stays for work with no
 * user (scheduled collection, notification delivery) and for admin-only operational pages.
 */
export async function getSupabaseUserClient(): Promise<DataClient> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) throw new SupabaseConfigurationError();
  const token = (await cookies()).get(accessTokenCookie)?.value;
  if (!token) throw new AuthenticationRequiredError();
  return createClient<Database>(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}
