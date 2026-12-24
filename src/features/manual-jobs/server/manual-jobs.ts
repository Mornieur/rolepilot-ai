import 'server-only';

import type { PersistedJob } from '@/types/domain';
import { postExternalId, withPostReference } from '@/features/manual-jobs/linkedin';
import type { ManualJobInput } from '@/features/manual-jobs/schema';
import { collectedJobIdentity } from '@/features/manual-jobs/url';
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

/** `monitored`: the ad is already collected from the company's board; nothing was written. */
export type ManualJobSaveResult = {
  job: PersistedJob;
  status: 'created' | 'updated' | 'monitored';
};

/**
 * Creates or updates a manual job owned by an already-authorized profile. The same link for the
 * same profile always resolves to one row; decisions attached to it are preserved. A job first
 * saved from a LinkedIn post becomes the official ad's row once that link is known.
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
    description_text: withPostReference(input.description, input.post),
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
  const update = async (
    id: string,
    official: { source_platform?: string; external_id?: string } = {},
  ): Promise<ManualJobSaveResult> => {
    const { data, error } = await client
      .from('jobs')
      .update({ ...fields, ...official })
      .eq('id', id)
      .eq('owner_profile_id', identity.owner_profile_id)
      .select()
      .single();
    if (error || !data) fail('update');
    return { job: toPersistedJob(data!), status: 'updated' };
  };

  /** The row this post already belongs to: saved from the post alone, or citing it. */
  const findByPost = async () => {
    if (!input.post) return null;
    const own = () =>
      client
        .from('jobs')
        .select('id')
        .eq('provider', identity.provider)
        .eq('owner_profile_id', identity.owner_profile_id);
    const fromPost = await own()
      .eq('source_platform', 'linkedin')
      .eq('external_id', postExternalId(input.post))
      .maybeSingle();
    if (fromPost.error) fail('post lookup');
    if (fromPost.data) return { id: fromPost.data.id, postOnly: true };
    const citing = await own()
      .ilike('description_text', `%${input.post.url}`)
      .limit(1)
      .maybeSingle();
    if (citing.error) fail('post lookup');
    return citing.data ? { id: citing.data.id, postOnly: false } : null;
  };

  const collected = input.postOnly ? null : collectedJobIdentity(input.source.canonicalUrl);
  if (collected) {
    const { data, error } = await client
      .from('jobs')
      .select()
      .eq('provider', collected.provider)
      .eq('external_id', collected.externalId)
      .limit(1)
      .maybeSingle();
    if (error) fail('collected lookup');
    if (data) return { job: toPersistedJob(data), status: 'monitored' };
  }
  const existingId = await findExisting();
  if (existingId) return update(existingId);
  const byPost = await findByPost();
  if (byPost) {
    // The post alone never overwrites the official ad it was already linked to.
    if (input.postOnly) {
      const { data, error } = await client
        .from('jobs')
        .select()
        .eq('id', byPost.id)
        .eq('owner_profile_id', identity.owner_profile_id)
        .single();
      if (error || !data) fail('post read');
      return { job: toPersistedJob(data!), status: 'updated' };
    }
    if (byPost.postOnly)
      return update(byPost.id, {
        source_platform: identity.source_platform,
        external_id: identity.external_id,
      });
  }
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
