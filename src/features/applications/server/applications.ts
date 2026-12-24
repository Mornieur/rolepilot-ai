import 'server-only';

import {
  APPLICATION_NOTES_MAX,
  isApplicationStage,
  type ApplicationEvent,
  type ApplicationEventKind,
  type ApplicationStage,
  type TrackedApplication,
} from '@/features/applications/types';
import { getSupabaseServerClient } from '@/features/profiles/server/supabase';
import type { JobApplicationEventRow } from '@/features/profiles/types/database';
import type { DataClient } from '@/features/auth/server/user-client';
import { PagedReadError, readAllPages } from '@/lib/paged-reads';

/** Messages are generic on purpose: notes and database details never reach logs or the page. */
export class ApplicationTrackingDataError extends Error {
  constructor(message = 'O acompanhamento está indisponível agora. Tente novamente.') {
    super(message);
  }
}

export type ApplicationStageOutcome =
  'changed' | 'unchanged' | 'conflict' | 'duplicate' | 'not_found' | 'undone' | 'nothing_to_undo';

export type ApplicationStageResult = {
  outcome: ApplicationStageOutcome;
  /** The persisted stage after the call; null when the application does not exist. */
  stage: ApplicationStage | null;
};

const eventKinds: readonly ApplicationEventKind[] = ['created', 'imported', 'change', 'correction'];
const outcomes: readonly ApplicationStageOutcome[] = [
  'changed',
  'unchanged',
  'conflict',
  'duplicate',
  'not_found',
  'undone',
  'nothing_to_undo',
];

/**
 * The stage history is a stack: an undo reverts the newest `change` that no correction has
 * reverted yet. Mirrors undo_job_application_stage in the database.
 */
export function canUndoEvents(
  events: ReadonlyArray<Pick<JobApplicationEventRow, 'id' | 'kind' | 'undoes_event_id'>>,
) {
  const undone = new Set(
    events.filter((event) => event.kind === 'correction').map((event) => event.undoes_event_id),
  );
  return events.some((event) => event.kind === 'change' && !undone.has(event.id));
}

function toEvent(row: JobApplicationEventRow): ApplicationEvent | null {
  if (
    !eventKinds.includes(row.kind as ApplicationEventKind) ||
    !isApplicationStage(row.to_stage) ||
    (row.from_stage !== null && !isApplicationStage(row.from_stage))
  )
    return null;
  return {
    id: row.id,
    kind: row.kind as ApplicationEventKind,
    fromStage: row.from_stage as ApplicationStage | null,
    toStage: row.to_stage,
    createdAt: row.created_at,
  };
}

type AppliedJob = {
  id: string;
  title: string;
  company_name: string | null;
  original_url: string | null;
  is_active: boolean | null;
  owner_profile_id: string | null;
  target_company_id: string | null;
  target_companies: { name: string } | null;
};
type ApplicationWithRelations = {
  id: string;
  profile_id: string;
  job_id: string;
  stage: string;
  applied_at: string | null;
  updated_at: string;
  jobs: AppliedJob | null;
  job_application_events: JobApplicationEventRow[] | null;
};

/** Pages through a read and turns any failure into the generic tracking error. */
async function readTracking<T>(readPage: Parameters<typeof readAllPages<T>>[1]) {
  try {
    return await readAllPages('carregar candidaturas', readPage);
  } catch (error) {
    if (error instanceof PagedReadError) {
      console.error(`Application tracking read failed (${error.code}).`);
      throw new ApplicationTrackingDataError();
    }
    throw error;
  }
}

/**
 * One profile's applications with their job, company and stage history, joined by PostgREST
 * through the foreign keys in the same request. Notes and kits are read for the profile and
 * joined here. No request carries a list of ids, so the number of applications never grows a
 * URL past the gateway's limit.
 */
async function loadTrackedApplications(
  profileId: string,
  jobId?: string,
  client: DataClient = getSupabaseServerClient(),
): Promise<TrackedApplication[]> {
  const [applications, statusRows, kitRows] = await Promise.all([
    readTracking<ApplicationWithRelations>((from, to) => {
      let query = client
        .from('job_applications')
        .select(
          '*, jobs(id,title,company_name,original_url,is_active,owner_profile_id,target_company_id,target_companies(name)), job_application_events(*)',
        )
        .eq('profile_id', profileId);
      if (jobId) query = query.eq('job_id', jobId);
      // The hand-written Database type has no relationships; the foreign keys exist.
      return query.order('id', { ascending: true }).range(from, to) as unknown as PromiseLike<{
        data: ApplicationWithRelations[] | null;
        error: { code?: string } | null;
        status?: number;
      }>;
    }),
    readTracking<{ job_id: string; notes: string | null; status: string }>((from, to) =>
      client
        .from('job_user_statuses')
        .select('job_id,notes,status')
        .eq('profile_id', profileId)
        .order('job_id', { ascending: true })
        .range(from, to),
    ),
    readTracking<{ job_id: string }>((from, to) =>
      client
        .from('application_kits')
        .select('job_id')
        .eq('profile_id', profileId)
        .order('job_id', { ascending: true })
        .range(from, to),
    ),
  ]);
  if (!applications.length) return [];

  const notesByJob = new Map(statusRows.map((row) => [row.job_id, row.notes]));
  const decisionByJob = new Map(statusRows.map((row) => [row.job_id, row.status]));
  const jobsWithKit = new Set(kitRows.map((row) => row.job_id));
  const byTime = (a: JobApplicationEventRow, b: JobApplicationEventRow) =>
    Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id);

  const tracked: TrackedApplication[] = [];
  for (const application of applications) {
    const job = application.jobs;
    // Defense in depth: the database already refuses jobs the profile cannot see.
    if (!job || (job.owner_profile_id && job.owner_profile_id !== profileId)) continue;
    if (!isApplicationStage(application.stage)) continue;
    const rows = [...(application.job_application_events ?? [])].sort(byTime);
    const events = rows.map(toEvent).filter((event): event is ApplicationEvent => event !== null);
    tracked.push({
      id: application.id,
      profileId: application.profile_id,
      jobId: application.job_id,
      stage: application.stage,
      appliedAt: application.applied_at,
      lastChangedAt: events.at(-1)?.createdAt ?? application.updated_at,
      notes: notesByJob.get(application.job_id) ?? '',
      canUndo: canUndoEvents(rows),
      hasKit: jobsWithKit.has(application.job_id),
      decisionUndone: decisionByJob.get(application.job_id) !== 'applied',
      job: {
        title: job.title,
        companyName: job.company_name ?? job.target_companies?.name ?? null,
        originalUrl: job.original_url ?? null,
        isActive: job.is_active ?? true,
      },
      events,
    });
  }
  return tracked.sort((a, b) => Date.parse(b.lastChangedAt) - Date.parse(a.lastChangedAt));
}

/** Newest change first. Callers must have authorized the profile. */
export const listTrackedApplications = (profileId: string, client?: DataClient) =>
  loadTrackedApplications(profileId, undefined, client);

export async function getTrackedApplication(profileId: string, jobId: string, client?: DataClient) {
  return (await loadTrackedApplications(profileId, jobId, client))[0] ?? null;
}

function parseOutcome(data: unknown): ApplicationStageResult {
  const row = (Array.isArray(data) ? data[0] : data) as {
    outcome?: unknown;
    stage?: unknown;
  } | null;
  if (!outcomes.includes(row?.outcome as ApplicationStageOutcome))
    throw new ApplicationTrackingDataError();
  return {
    outcome: row?.outcome as ApplicationStageOutcome,
    stage: isApplicationStage(row?.stage) ? row.stage : null,
  };
}

export async function changeApplicationStage(
  profileId: string,
  jobId: string,
  toStage: ApplicationStage,
  expectedStage: ApplicationStage,
  requestId: string,
): Promise<ApplicationStageResult> {
  const { data, error } = await getSupabaseServerClient().rpc('change_job_application_stage', {
    p_profile_id: profileId,
    p_job_id: jobId,
    p_to_stage: toStage,
    p_expected_stage: expectedStage,
    p_request_id: requestId,
  });
  if (error) throw new ApplicationTrackingDataError();
  return parseOutcome(data);
}

export async function undoApplicationStage(
  profileId: string,
  jobId: string,
  expectedStage: ApplicationStage,
  requestId: string,
): Promise<ApplicationStageResult> {
  const { data, error } = await getSupabaseServerClient().rpc('undo_job_application_stage', {
    p_profile_id: profileId,
    p_job_id: jobId,
    p_expected_stage: expectedStage,
    p_request_id: requestId,
  });
  if (error) throw new ApplicationTrackingDataError();
  return parseOutcome(data);
}

/** Notes share job_user_statuses.notes with the triage decision. Returns null without a row. */
export async function saveApplicationNotes(
  profileId: string,
  jobId: string,
  notes: string,
): Promise<string | null> {
  const trimmed = notes.trim();
  if (trimmed.length > APPLICATION_NOTES_MAX)
    throw new ApplicationTrackingDataError('As notas são longas demais.');
  const { data, error } = await getSupabaseServerClient()
    .from('job_user_statuses')
    .update({ notes: trimmed === '' ? null : trimmed })
    .eq('profile_id', profileId)
    .eq('job_id', jobId)
    .select('notes');
  if (error) throw new ApplicationTrackingDataError();
  const row = data?.[0];
  return row ? (row.notes ?? '') : null;
}
