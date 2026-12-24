import 'server-only';
import type { JobUserStatus } from '@/types/domain';
import { jobStatusInputSchema } from '@/features/job-actions/schema';
import { getSupabaseServerClient } from '@/features/profiles/server/supabase';
import type { DataClient } from '@/features/auth/server/user-client';
import { PagedReadError, readAllPages } from '@/lib/paged-reads';
export class JobStatusDataError extends Error {
  /** Safe diagnostic code (PostgREST code or HTTP status), never request data. */
  readonly code?: string;
  /** Short operation name shown with the failure, e.g. "carregar decisões". */
  readonly operation?: string;
  constructor(
    message = 'Não foi possível salvar a decisão da vaga.',
    code?: string,
    operation?: string,
  ) {
    super(message);
    this.code = code;
    this.operation = operation;
  }
}
const allowed: JobUserStatus[] = ['new', 'saved', 'ignored', 'applied', 'rejected'];
export const isJobUserStatus = (value: string): value is JobUserStatus =>
  allowed.includes(value as JobUserStatus);
export async function getStatus(profileId: string, jobId: string) {
  const { data, error } = await getSupabaseServerClient()
    .from('job_user_statuses')
    .select('*')
    .eq('profile_id', profileId)
    .eq('job_id', jobId)
    .maybeSingle();
  if (error) throw new JobStatusDataError();
  return data
    ? { status: data.status as JobUserStatus, notes: data.notes }
    : { status: 'new' as const, notes: null };
}

/**
 * All of one profile's decisions, read page by page. The filter is the profile only: sending
 * the visible job ids in `in.(...)` built a ~30 KB URL with 763 jobs, which the Supabase
 * gateway rejects. A profile has at most one decision per job, so this stays proportional to
 * what the person actually decided; the join with the jobs on screen happens here.
 *
 * Pass the person's session client (RLS: `job_user_statuses_owned`) for reads on their behalf;
 * the service-role default is for the scheduled notification path, which has no user.
 */
async function readProfileStatusRows(profileId: string, client: DataClient) {
  try {
    return await readAllPages('carregar decisões', (from, to) =>
      client
        .from('job_user_statuses')
        .select('job_id,status')
        .eq('profile_id', profileId)
        .order('job_id', { ascending: true })
        .range(from, to),
    );
  } catch (error) {
    if (error instanceof PagedReadError)
      throw new JobStatusDataError(
        'As decisões das vagas não puderam ser carregadas.',
        error.code,
        error.operation,
      );
    throw error;
  }
}

export type ProfileDecisions = {
  /** Known decisions by job id. A job without an entry has no decision ("nova"). */
  statuses: Record<string, JobUserStatus>;
  /** Jobs whose stored decision is not one RolePilot knows: never shown as "sem decisão". */
  unknownJobIds: Set<string>;
};

export async function readProfileDecisions(
  profileId: string,
  jobIds: readonly string[],
  client: DataClient = getSupabaseServerClient(),
): Promise<ProfileDecisions> {
  const decisions: ProfileDecisions = { statuses: {}, unknownJobIds: new Set() };
  if (!jobIds.length) return decisions;
  const wanted = new Set(jobIds);
  for (const row of await readProfileStatusRows(profileId, client)) {
    if (!wanted.has(row.job_id)) continue;
    if (isJobUserStatus(row.status)) decisions.statuses[row.job_id] = row.status;
    else decisions.unknownJobIds.add(row.job_id);
  }
  return decisions;
}

export async function listStatusesForJobs(
  profileId: string,
  jobIds: readonly string[],
  client: DataClient = getSupabaseServerClient(),
) {
  return (await readProfileDecisions(profileId, jobIds, client)).statuses;
}
export async function saveStatus(
  profileId: string,
  jobId: string,
  status: JobUserStatus,
  notes?: string | null,
) {
  const parsed = jobStatusInputSchema.safeParse({
    profileId,
    jobId,
    status,
    notes: notes ?? undefined,
  });
  if (!parsed.success) throw new JobStatusDataError('A decisão da vaga é inválida.');
  const { data, error } = await getSupabaseServerClient()
    .from('job_user_statuses')
    .upsert(
      {
        profile_id: parsed.data.profileId,
        job_id: parsed.data.jobId,
        status: parsed.data.status,
        // Notes are only written when passed: a plain decision must not erase them.
        ...(notes === undefined ? {} : { notes: parsed.data.notes ?? null }),
      },
      { onConflict: 'profile_id,job_id' },
    )
    .select()
    .single();
  if (error || !data) throw new JobStatusDataError();
  return { status: data.status as JobUserStatus, notes: data.notes };
}
export const updateStatus = saveStatus;

export type UndoStatusResult =
  | { outcome: 'undone'; status: 'new' }
  /** The stored decision is no longer the one being undone (another tab, a repeated click). */
  | { outcome: 'changed'; status: JobUserStatus };

/**
 * Reverts one decision to "sem decisão", only if it is still `expected`. The condition makes a
 * repeated or late request harmless: it never undoes a decision taken afterwards. Notes stay.
 * Undoing `applied` changes only this decision: the application and its history are kept
 * (open_application_from_decision never deletes them).
 */
export async function undoStatus(
  profileId: string,
  jobId: string,
  expected: Exclude<JobUserStatus, 'new'>,
): Promise<UndoStatusResult> {
  const client = getSupabaseServerClient();
  const { data, error } = await client
    .from('job_user_statuses')
    .update({ status: 'new' })
    .eq('profile_id', profileId)
    .eq('job_id', jobId)
    .eq('status', expected)
    .select('status');
  if (error) throw new JobStatusDataError('Não foi possível desfazer a decisão.', error.code);
  if (data?.length) return { outcome: 'undone', status: 'new' };
  const current = await getStatus(profileId, jobId);
  return current.status === 'new'
    ? { outcome: 'undone', status: 'new' }
    : { outcome: 'changed', status: current.status };
}

/** The application opened by an `applied` decision, if any, for the undo confirmation. */
export async function getApplicationStage(profileId: string, jobId: string) {
  const { data, error } = await getSupabaseServerClient()
    .from('job_applications')
    .select('stage')
    .eq('profile_id', profileId)
    .eq('job_id', jobId)
    .maybeSingle();
  if (error) throw new JobStatusDataError('Não foi possível verificar o acompanhamento.');
  return (data?.stage as string | undefined) ?? null;
}
/** Decision counts for one profile, optionally only for the given jobs (e.g. the active ones). */
export async function listStatusCountsByProfile(
  profileId: string,
  client: DataClient = getSupabaseServerClient(),
  onlyJobIds?: ReadonlySet<string>,
) {
  const data = (await readProfileStatusRows(profileId, client)).filter(
    (row) => !onlyJobIds || onlyJobIds.has(row.job_id),
  );
  const counts: Record<JobUserStatus, number> = {
    new: 0,
    saved: 0,
    ignored: 0,
    applied: 0,
    rejected: 0,
  };
  for (const row of data ?? []) if (isJobUserStatus(row.status)) counts[row.status] += 1;
  return counts;
}
