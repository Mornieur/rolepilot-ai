import { createClient } from '@supabase/supabase-js';

import { readLocalSupabase } from './support/local-supabase';

/** Fails fast when the local database is missing the schema the app expects. */
export default async function globalSetup() {
  const { apiUrl, serviceRoleKey } = readLocalSupabase();
  const client = createClient(apiUrl, serviceRoleKey, { auth: { persistSession: false } });
  const { error } = await client
    .from('jobs')
    .select('id, owner_profile_id, source_platform')
    .limit(1);
  if (error)
    throw new Error(
      `Local Supabase schema is not ready (${error.message}). Run \`npx supabase db reset\`.`,
    );
}
