import 'server-only';

import type { PersistedJob } from '@/types/domain';
import type { ManualJobInput } from '@/features/manual-jobs/schema';
import { toPersistedJob } from '@/features/jobs/server/job-mapper';
import { getSupabaseServerClient } from '@/features/profiles/server/supabase';

export class ManualJobDataError extends Error {
  constructor() {
    super('Não foi possível salvar a vaga. Tente novamente.');
  }
}
const fail = (operation: string): never => {
  console.error(`Manual job ${operation} failed.`);
  throw new ManualJobDataError();
};

export type ManualJobSaveResult = { job: PersistedJob; status: 'created' | 'updated' };

/**
 * Creates or updates a manual job owned by an already-authorized profile. The same link for the
 * same profile always resolves to one row; decisions attached to it are preserved.
 */
export async function saveManualJob(input: ManualJobInput): Promise<ManualJobSaveResult> {
  const client = getSupabaseServerClient();
  const identity = {
    provider: 'manual',
    owner_profile_id: input.profileId,
    source_platform: input.source.platform,
    external_id: input.source.externalId,
  } as const;
  const now = new Date().toISOString();
  const fields = {
    title: input.title,
    company_name: input.companyName,
    location: input.location,
    description_text: input.description,
    original_url: input.source.canonicalUrl,
    offices: input.workModel ? [input.workModel] : [],
    departments: [],
    language: null,
    source_updated_at: null,
    last_seen_at: now,
    is_active: true,
    missing_successful_runs: 0,
    closed_at: null,
  };
  const findExisting = async () => {
    const { data, error } = await client
      .from('jobs')
      .select('id')
      .eq('provider', identity.provider)
      .eq('owner_profile_id', identity.owner_profile_id)
      .eq('source_platform', identity.source_platform)
      .eq('external_id', identity.external_id)
      .maybeSingle();
    if (error) fail('lookup');
    return data?.id ?? null;
  };
  const update = async (id: string): Promise<ManualJobSaveResult> => {
    const { data, error } = await client
      .from('jobs')
      .update(fields)
      .eq('id', id)
      .eq('owner_profile_id', identity.owner_profile_id)
      .select()
      .single();
    if (error || !data) fail('update');
    return { job: toPersistedJob(data!), status: 'updated' };
  };

  const existingId = await findExisting();
  if (existingId) return update(existingId);
  const { data, error } = await client
    .from('jobs')
    .insert({ ...identity, ...fields, target_company_id: null, first_seen_at: now })
    .select()
    .single();
  if (error?.code === '23505') {
    const racedId = await findExisting();
    if (racedId) return update(racedId);
  }
  if (error || !data) fail('create');
  return { job: toPersistedJob(data!), status: 'created' };
}
