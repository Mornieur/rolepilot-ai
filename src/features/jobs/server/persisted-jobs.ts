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

/** Rows per write: bounds the id list in the request URL and the size of the request body. */
export const JOB_WRITE_BATCH_SIZE = 50;

function chunks<T>(items: T[]): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += JOB_WRITE_BATCH_SIZE)
    result.push(items.slice(index, index + JOB_WRITE_BATCH_SIZE));
  return result;
}

/**
 * Persists one company's collected jobs in batches: one request per job made large boards
 * exceed the scheduled function's time limit. Jobs not seen in this run move toward closure only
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
  const incoming = new Map<string, ExternalJobPreview>();
  for (const preview of previews) {
    if (preview.provider !== provider || preview.companyId !== companyId)
      throw new PersistedJobDataError();
    if (incoming.has(preview.externalId)) result.skipped += 1;
    else incoming.set(preview.externalId, preview);
  }

  const now = new Date().toISOString();
  const seen = { last_seen_at: now, is_active: true, missing_successful_runs: 0, closed_at: null };
  const created: ExternalJobPreview[] = [];
  const updated: { preview: ExternalJobPreview; firstSeenAt: string }[] = [];
  const unchangedIds: string[] = [];
  const seenIds = new Set<string>();
  for (const preview of incoming.values()) {
    const current = byIdentity.get(`${provider}:${companyId}:${preview.externalId}`);
    if (current) seenIds.add(current.id);
    const status = collectionStatus(current, preview);
    if (!current || status === 'created') created.push(preview);
    else if (status === 'updated') updated.push({ preview, firstSeenAt: current.firstSeenAt });
    else unchangedIds.push(current.id);
  }

  for (const ids of chunks(unchangedIds)) {
    const { error } = await client.from('jobs').update(seen).in('id', ids);
    if (error) fail('update');
  }
  for (const batch of chunks(updated)) {
    const { error } = await client.from('jobs').upsert(
      batch.map(({ preview, firstSeenAt }) => ({
        ...previewToJobFields(preview),
        ...seen,
        first_seen_at: firstSeenAt,
      })),
      { onConflict: 'provider,target_company_id,external_id' },
    );
    if (error) fail('update');
  }

  const absentIds = new Map<number, string[]>();
  for (const job of confirmAbsence ? existing : []) {
    if (seenIds.has(job.id)) continue;
    // A closed job that is still absent has nothing left to record. Rewriting it on every run
    // made each collection pay for the whole closed history, not only for the open jobs.
    if (job.isActive === false && job.closedAt) continue;
    const missing = (job.missingSuccessfulRuns ?? 0) + 1;
    absentIds.set(missing, [...(absentIds.get(missing) ?? []), job.id]);
  }
  for (const [missing, allIds] of absentIds) {
    const closed = missing >= 3;
    for (const ids of chunks(allIds)) {
      const { error } = await client
        .from('jobs')
        .update({
          missing_successful_runs: missing,
          is_active: !closed,
          closed_at: closed ? now : null,
        })
        .in('id', ids);
      if (error) fail('lifecycle update');
    }
  }

  // Inserts come last: a failure in the writes above must not leave new jobs stored without
  // reaching the notification step, because the next run would no longer see them as new.
  for (const batch of chunks(created)) {
    const { data, error } = await client
      .from('jobs')
      .insert(
        batch.map((preview) => ({
          ...previewToJobFields(preview),
          first_seen_at: now,
          last_seen_at: now,
        })),
      )
      .select();
    if (error) fail(error.code === '23505' ? 'unique conflict' : 'create');
    if (data?.length !== batch.length) throw new PersistedJobDataError();
    result.createdJobs.push(...data.map(toPersistedJob));
  }

  result.created = created.length;
  result.updated = updated.length;
  result.unchanged = unchangedIds.length;
  const createdIds = new Map(result.createdJobs.map((job) => [job.externalId, job.id]));
  const updatedIds = new Set(updated.map(({ preview }) => preview.externalId));
  for (const preview of incoming.values()) {
    const { externalId, title } = preview;
    const current = byIdentity.get(`${provider}:${companyId}:${externalId}`);
    const persistedJobId = current?.id ?? createdIds.get(externalId);
    if (!persistedJobId) throw new PersistedJobDataError();
    const status = !current ? 'created' : updatedIds.has(externalId) ? 'updated' : 'unchanged';
    result.jobs.push({ externalId, title, status, persistedJobId });
  }
  result.completedAt = new Date().toISOString();
  return result;
}
