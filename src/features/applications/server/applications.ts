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

async function loadTrackedApplications(
  profileId: string,
  jobId?: string,
): Promise<TrackedApplication[]> {
  const client = getSupabaseServerClient();
  let query = client.from('job_applications').select('*').eq('profile_id', profileId);
  if (jobId) query = query.eq('job_id', jobId);
  const applicationsResult = await query;
  if (applicationsResult.error) throw new ApplicationTrackingDataError();
  const applications = applicationsResult.data ?? [];
  if (!applications.length) return [];

  const applicationIds = applications.map((application) => application.id);
  const jobIds = [...new Set(applications.map((application) => application.job_id))];
  const [eventsResult, jobsResult, statusesResult, kitsResult] = await Promise.all([
    client
      .from('job_application_events')
      .select('*')
      .in('application_id', applicationIds)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true }),
    client
      .from('jobs')
      .select('id,title,company_name,original_url,is_active,owner_profile_id,target_company_id')
      .in('id', jobIds),
    client
      .from('job_user_statuses')
      .select('job_id,notes')
      .eq('profile_id', profileId)
      .in('job_id', jobIds),
    client
      .from('application_kits')
      .select('job_id')
      .eq('profile_id', profileId)
      .in('job_id', jobIds),
  ]);
  if (eventsResult.error || jobsResult.error || statusesResult.error || kitsResult.error)
    throw new ApplicationTrackingDataError();

  const jobs = new Map((jobsResult.data ?? []).map((job) => [job.id, job]));
  const companyIds = [
    ...new Set(
      (jobsResult.data ?? [])
        .filter((job) => !job.company_name && job.target_company_id)
        .map((job) => job.target_company_id as string),
    ),
  ];
  const companyNames = new Map<string, string>();
  if (companyIds.length) {
    const companies = await client.from('target_companies').select('id,name').in('id', companyIds);
    if (companies.error) throw new ApplicationTrackingDataError();
    for (const company of companies.data ?? []) companyNames.set(company.id, company.name);
  }

  const eventRowsByApplication = new Map<string, JobApplicationEventRow[]>();
  for (const row of eventsResult.data ?? []) {
    const list = eventRowsByApplication.get(row.application_id) ?? [];
    list.push(row);
    eventRowsByApplication.set(row.application_id, list);
  }
  const notesByJob = new Map((statusesResult.data ?? []).map((row) => [row.job_id, row.notes]));
  const jobsWithKit = new Set((kitsResult.data ?? []).map((row) => row.job_id));

  const tracked: TrackedApplication[] = [];
  for (const application of applications) {
    const job = jobs.get(application.job_id);
    // Defense in depth: the database already refuses jobs the profile cannot see.
    if (!job || (job.owner_profile_id && job.owner_profile_id !== profileId)) continue;
    if (!isApplicationStage(application.stage)) continue;
    const rows = eventRowsByApplication.get(application.id) ?? [];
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
      job: {
        title: job.title,
        companyName:
          job.company_name ??
          (job.target_company_id ? (companyNames.get(job.target_company_id) ?? null) : null),
        originalUrl: job.original_url ?? null,
        isActive: job.is_active ?? true,
      },
      events,
    });
  }
  return tracked.sort((a, b) => Date.parse(b.lastChangedAt) - Date.parse(a.lastChangedAt));
}

/** Newest change first. Callers must have authorized the profile. */
export const listTrackedApplications = (profileId: string) => loadTrackedApplications(profileId);

export async function getTrackedApplication(profileId: string, jobId: string) {
  return (await loadTrackedApplications(profileId, jobId))[0] ?? null;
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
