import 'server-only';

import type { PersistedJob } from '@/types/domain';
import type { CollectedJobProvider, ExternalJobPreview } from '@/features/job-sources/types';
import { collectionStatus, type CollectionStatus } from '@/features/jobs/collection';
import { previewToJobFields, toPersistedJob } from '@/features/jobs/server/job-mapper';
import { getSupabaseServerClient } from '@/features/profiles/server/supabase';
import type { DataClient } from '@/features/auth/server/user-client';
import { PagedReadError, readAllPages } from '@/lib/paged-reads';

export class PersistedJobDataError extends Error {
  /** Safe diagnostic code (PostgREST code or HTTP status), never request data. */
  readonly code?: string;
  readonly operation?: string;
  constructor(
    message = 'Não foi possível salvar as vagas coletadas. Tente novamente.',
    code?: string,
    operation?: string,
  ) {
    super(message);
    this.code = code;
    this.operation = operation;
  }
}
const fail = (operation: string): never => {
  console.error(`Persisted job ${operation} failed.`);
  throw new PersistedJobDataError();
};
const failRead = (operation: string, code?: string): never => {
  console.error(`Persisted job ${operation} failed${code ? ` (${code})` : ''}.`);
  throw new PersistedJobDataError(
    'Não foi possível carregar as vagas coletadas. Tente novamente.',
    code,
    'carregar vagas',
  );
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

/** Server-only extension: the rows inserted by this run, exactly as stored. */
export type PersistedCollection = JobCollectionResult & { createdJobs: PersistedJob[] };

async function read<T>(
  operation: string,
  readPage: Parameters<typeof readAllPages<T>>[1],
): Promise<T[]> {
  try {
    return await readAllPages(`jobs.${operation}`, readPage);
  } catch (error) {
    if (error instanceof PagedReadError) failRead(operation, error.code);
    throw error;
  }
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Lists jobs visible in a context. Without a profile only shared (collected) jobs are returned;
 * with an authorized profile id, that profile's manual jobs are included as well. Manual jobs
 * of other profiles are never returned.
 */
export async function listPersistedJobs(
  options: { profileId?: string; client?: DataClient } = {},
): Promise<PersistedJob[]> {
  if (options.profileId !== undefined && !uuidPattern.test(options.profileId)) failRead('list');
  // With the person's session client, RLS (`jobs_select_visible`) also applies; the explicit
  // owner filter stays because an admin's RLS would otherwise include other profiles' jobs.
  const client = options.client ?? getSupabaseServerClient();
  const rows = await read('list', (from, to) => {
    const query = client.from('jobs').select('*');
    const visible = options.profileId
      ? query.or(`owner_profile_id.is.null,owner_profile_id.eq.${options.profileId}`)
      : query.is('owner_profile_id', null);
    // `id` breaks ties so consecutive pages never overlap or skip a job.
    return visible
      .order('last_seen_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, to);
  });
  return rows.map(toPersistedJob);
}
export const COLLECTED_JOBS_PAGE_SIZE = 50;

/**
 * One page of the shared (collected) jobs, newest first, with the total. The Vagas page used to
 * read and render every collected job (and every description) on each visit: the navigation
 * response grew with the collection (~1 MB for 900 jobs) and the click looked dead meanwhile.
 */
export async function listCollectedJobsPage(
  page: number,
  pageSize = COLLECTED_JOBS_PAGE_SIZE,
): Promise<{ jobs: PersistedJob[]; total: number }> {
  const from = (page - 1) * pageSize;
  const { data, error, count, status } = await getSupabaseServerClient()
    .from('jobs')
    .select('*', { count: 'exact' })
    .is('owner_profile_id', null)
    .order('last_seen_at', { ascending: false })
    .order('id', { ascending: true })
    .range(from, from + pageSize - 1);
  // PostgREST answers 416 for a range past the end: that is an empty page, not a failure.
  if (error && status !== 416) failRead('list page', error.code);
  return { jobs: (data ?? []).map(toPersistedJob), total: count ?? 0 };
}

export async function listManualJobsForProfile(profileId: string): Promise<PersistedJob[]> {
  if (!uuidPattern.test(profileId)) failRead('list manual');
  const { data, error } = await getSupabaseServerClient()
    .from('jobs')
    .select('*')
    .eq('provider', 'manual')
    .eq('owner_profile_id', profileId)
    .order('created_at', { ascending: false });
  if (error) failRead('list manual', error.code);
  return (data ?? []).map(toPersistedJob);
}
export async function getPersistedJobById(id: string): Promise<PersistedJob | null> {
  const { data, error } = await getSupabaseServerClient()
    .from('jobs')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) failRead('lookup', error.code);
  return data ? toPersistedJob(data) : null;
}
/**
 * Every job of a company and provider, closed history included. Collection matches incoming
 * postings against this list, so a truncated read (PostgREST returns at most 1,000 rows per
 * request) would re-insert known jobs and fail on the unique source identity.
 */
export async function listPersistedJobsByCompany(
  companyId: string,
  provider: CollectedJobProvider,
): Promise<PersistedJob[]> {
  const client = getSupabaseServerClient();
  const rows = await read('list', (from, to) =>
    client
      .from('jobs')
      .select('*')
      .eq('target_company_id', companyId)
      .eq('provider', provider)
      .order('id', { ascending: true })
      .range(from, to),
  );
  return rows.map(toPersistedJob);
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
): Promise<PersistedCollection> {
  const provider = options.provider ?? 'greenhouse';
  const confirmAbsence = options.confirmAbsence ?? true;
  const existing = await listPersistedJobsByCompany(companyId, provider);
  const byIdentity = new Map(
    existing.map((job) => [`${job.provider}:${job.targetCompanyId}:${job.externalId}`, job]),
  );
  const result: PersistedCollection = {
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
    createdJobs: [],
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
      result.createdJobs.push(toPersistedJob(data));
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
