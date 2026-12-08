import 'server-only';

import { createClient } from '@supabase/supabase-js';

import type { Database } from '@/features/profiles/types/database';

export class SupabaseConfigurationError extends Error {
  constructor() {
    super(
      'O Supabase não está configurado. Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY em .env.local.',
    );
  }
}

export function getSupabaseServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) throw new SupabaseConfigurationError();

  return createClient<Database>(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
