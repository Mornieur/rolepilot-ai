import 'server-only';

import type { PersistedJob } from '@/types/domain';
import type { CollectedJobProvider, ExternalJobPreview } from '@/features/job-sources/types';
import { collectionStatus, type CollectionStatus } from '@/features/jobs/collection';
import { previewToJobFields, toPersistedJob } from '@/features/jobs/server/job-mapper';
import { getSupabaseServerClient } from '@/features/profiles/server/supabase';

export class PersistedJobDataError extends Error {
  constructor(message = 'Não foi possível salvar as vagas coletadas. Tente novamente.') {
    super(message);
  }
}
const fail = (operation: string): never => {
  console.error(`Persisted job ${operation} failed.`);
  throw new PersistedJobDataError();
};

export type JobCollectionResult = {
  companyId: string;
  provider: CollectedJobProvider;
  startedAt: string;
  completedAt: string;
  discovered: number;
  created: number;
  updated: number;
  unchanged: number;
  skipped: number;
  malformed: number;
  jobs: { externalId: string; title: string; status: CollectionStatus; persistedJobId: string }[];
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Lists jobs visible in a context. Without a profile only shared (collected) jobs are returned;
 * with an authorized profile id, that profile's manual jobs are included as well. Manual jobs
 * of other profiles are never returned.
 */
export async function listPersistedJobs(
  options: { profileId?: string } = {},
): Promise<PersistedJob[]> {
  const query = getSupabaseServerClient()
    .from('jobs')
    .select('*')
    .order('last_seen_at', { ascending: false });
  if (options.profileId !== undefined && !uuidPattern.test(options.profileId)) fail('list');
  const { data, error } = options.profileId
    ? await query.or(`owner_profile_id.is.null,owner_profile_id.eq.${options.profileId}`)
    : await query.is('owner_profile_id', null);
  if (error) fail('list');
  return (data ?? []).map(toPersistedJob);
}
export async function listManualJobsForProfile(profileId: string): Promise<PersistedJob[]> {
  if (!uuidPattern.test(profileId)) fail('list manual');
  const { data, error } = await getSupabaseServerClient()
    .from('jobs')
    .select('*')
    .eq('provider', 'manual')
    .eq('owner_profile_id', profileId)
    .order('created_at', { ascending: false });
  if (error) fail('list manual');
  return (data ?? []).map(toPersistedJob);
}
export async function getPersistedJobById(id: string): Promise<PersistedJob | null> {
  const { data, error } = await getSupabaseServerClient()
    .from('jobs')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) fail('lookup');
  return data ? toPersistedJob(data) : null;
}
export async function listPersistedJobsByCompany(
  companyId: string,
  provider: CollectedJobProvider,
): Promise<PersistedJob[]> {
  const { data, error } = await getSupabaseServerClient()
    .from('jobs')
    .select('*')
    .eq('target_company_id', companyId)
    .eq('provider', provider);
  if (error) fail('list');
  return (data ?? []).map(toPersistedJob);
}
export async function listPersistedJobsByIds(ids: string[]): Promise<PersistedJob[]> {
  if (!ids.length) return [];
  const { data, error } = await getSupabaseServerClient().from('jobs').select('*').in('id', ids);
  if (error) fail('list by ids');
  return (data ?? []).map(toPersistedJob);
}

/**
 * Persists one company's collected jobs. Jobs not seen in this run move toward closure only
 * when `confirmAbsence` is true, i.e. the source returned a complete, fully parsed listing.
 */
export async function persistCollectedJobs(
  companyId: string,
  previews: ExternalJobPreview[],
  malformed: number,
  startedAt: string,
  options: { provider?: CollectedJobProvider; confirmAbsence?: boolean } = {},
): Promise<JobCollectionResult> {
  const provider = options.provider ?? 'greenhouse';
  const confirmAbsence = options.confirmAbsence ?? true;
  const existing = await listPersistedJobsByCompany(companyId, provider);
  const byIdentity = new Map(
    existing.map((job) => [`${job.provider}:${job.targetCompanyId}:${job.externalId}`, job]),
  );
  const result: JobCollectionResult = {
    companyId,
    provider,
    startedAt,
    completedAt: startedAt,
    discovered: previews.length,
    created: 0,
    updated: 0,
    unchanged: 0,
    skipped: 0,
    malformed,
    jobs: [],
  };
  const client = getSupabaseServerClient();
  const seen = new Set<string>();
  for (const preview of previews) {
    if (preview.provider !== provider || preview.companyId !== companyId)
      throw new PersistedJobDataError();
    const identity = `${provider}:${companyId}:${preview.externalId}`;
    if (seen.has(identity)) {
      result.skipped += 1;
      continue;
    }
    seen.add(identity);
    const current = byIdentity.get(identity);
    const status = collectionStatus(current, preview);
    const now = new Date().toISOString();
    if (status === 'created') {
      const { data, error } = await client
        .from('jobs')
        .insert({ ...previewToJobFields(preview), first_seen_at: now, last_seen_at: now })
        .select()
        .single();
      if (error) fail(error.code === '23505' ? 'unique conflict' : 'create');
      if (!data) throw new PersistedJobDataError();
      result.created += 1;
      result.jobs.push({
        externalId: preview.externalId,
        title: preview.title,
        status,
        persistedJobId: data.id,
      });
      continue;
    }
    if (!current) throw new PersistedJobDataError();
    const changes = {
      ...previewToJobFields(preview),
      last_seen_at: now,
      is_active: true,
      missing_successful_runs: 0,
      closed_at: null,
    };
    const { data, error } = await client
      .from('jobs')
      .update(changes)
      .eq('id', current.id)
      .select()
      .single();
    if (error) fail('update');
    if (!data) throw new PersistedJobDataError();
    result[status] += 1;
    result.jobs.push({
      externalId: preview.externalId,
      title: preview.title,
      status,
      persistedJobId: data.id,
    });
  }
  const seenIds = new Set(result.jobs.map((job) => job.persistedJobId));
  for (const job of confirmAbsence ? existing : []) {
    if (seenIds.has(job.id)) continue;
    // A closed job that is still absent has nothing left to record. Rewriting it on every run
    // made each collection pay one sequential write per closed job, which grows with history
    // and pushed the scheduled run past the function time limit.
    if (job.isActive === false && job.closedAt) continue;
    const missing = (job.missingSuccessfulRuns ?? 0) + 1;
    const closed = missing >= 3;
    const { error } = await client
      .from('jobs')
      .update({
        missing_successful_runs: missing,
        is_active: !closed,
        closed_at: closed ? new Date().toISOString() : null,
      })
      .eq('id', job.id);
    if (error) fail('lifecycle update');
  }
  result.completedAt = new Date().toISOString();
  return result;
}
