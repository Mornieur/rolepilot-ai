import 'server-only';

import { evaluateJob } from '@/features/job-evaluation/evaluate';
import { listStatusesForJobs } from '@/features/job-actions/server/job-statuses';
import { listCandidateProfiles } from '@/features/profiles/server/candidate-profiles';
import { getSupabaseServerClient } from '@/features/profiles/server/supabase';
import { isJobVisibleToProfile } from '@/features/jobs/server/job-mapper';
import type { PersistedJob } from '@/types/domain';
import type {
  JobNotificationErrorClassification,
  JobNotificationEvent,
  NotificationCandidateResult,
} from '@/features/job-notifications/types';
import { priorityForDeterministicScore } from '@/features/job-notifications/types';

export class JobNotificationEventDataError extends Error {
  constructor(message = 'Os eventos de notificacao estao indisponiveis no momento.') {
    super(message);
  }
}

const skipDiscoveryStatuses = new Set(['saved', 'ignored', 'applied', 'rejected']);
const mapEvent = (row: {
  id: string;
  profile_id: string;
  job_id: string;
  event_type: 'new_eligible_job';
  status: JobNotificationEvent['status'];
  priority: JobNotificationEvent['priority'];
  deterministic_score: number;
  channel: string | null;
  attempt_count: number;
  last_attempt_at: string | null;
  delivered_at: string | null;
  error_classification: JobNotificationErrorClassification | null;
  created_at: string;
}): JobNotificationEvent => ({
  id: row.id,
  profileId: row.profile_id,
  jobId: row.job_id,
  eventType: row.event_type,
  status: row.status,
  priority: row.priority,
  deterministicScore: row.deterministic_score,
  channel: row.channel,
  attemptCount: row.attempt_count,
  lastAttemptAt: row.last_attempt_at,
  deliveredAt: row.delivered_at,
  errorClassification: row.error_classification,
  createdAt: row.created_at,
});

/**
 * Creates "new eligible job" events for the jobs a collection run just inserted. It receives the
 * inserted rows themselves (not ids to re-read), so each event keeps the exact job identity of
 * that run and no request ever carries a list of job ids.
 */
export async function createNewEligibleJobNotificationEvents(
  createdJobs: readonly PersistedJob[],
): Promise<NotificationCandidateResult> {
  const jobs = [...new Map(createdJobs.map((job) => [job.id, job])).values()];
  const result: NotificationCandidateResult = {
    consideredJobIds: jobs.map((job) => job.id),
    eligible: 0,
    pending: 0,
    skipped: 0,
  };
  if (!jobs.length) return result;

  const profiles = await listCandidateProfiles();
  const client = getSupabaseServerClient();
  for (const profile of profiles) {
    const statuses = await listStatusesForJobs(
      profile.id,
      jobs.map((job) => job.id),
    );
    for (const job of jobs) {
      if (!job.isActive || !isJobVisibleToProfile(job, profile.id)) continue;
      const evaluation = evaluateJob(profile, job);
      if (!evaluation.eligible) continue;
      result.eligible += 1;
      const skipped = skipDiscoveryStatuses.has(statuses[job.id] ?? 'new');
      const { error } = await client.from('job_notification_events').upsert(
        {
          profile_id: profile.id,
          job_id: job.id,
          event_type: 'new_eligible_job',
          status: skipped ? 'skipped' : 'pending',
          priority: priorityForDeterministicScore(evaluation.score),
          deterministic_score: evaluation.score,
        },
        { onConflict: 'profile_id,job_id,event_type', ignoreDuplicates: true },
      );
      if (error) throw new JobNotificationEventDataError();
      if (skipped) result.skipped += 1;
      else result.pending += 1;
    }
  }
  return result;
}

export async function listPendingJobNotificationEvents(
  limit = 20,
): Promise<JobNotificationEvent[]> {
  const leaseExpiredAt = new Date(Date.now() - 60_000).toISOString();
  const { data, error } = await getSupabaseServerClient()
    .from('job_notification_events')
    .select('*')
    .eq('status', 'pending')
    .lt('attempt_count', 3)
    .or(`last_attempt_at.is.null,last_attempt_at.lt.${leaseExpiredAt}`)
    .order('created_at', { ascending: true })
    .limit(limit);
  if (error) throw new JobNotificationEventDataError();
  return (data ?? []).map(mapEvent);
}

export async function claimJobNotificationEventDelivery(
  event: Pick<JobNotificationEvent, 'id' | 'attemptCount' | 'lastAttemptAt'>,
): Promise<JobNotificationEvent | null> {
  const now = new Date().toISOString();
  let query = getSupabaseServerClient()
    .from('job_notification_events')
    .update({
      attempt_count: event.attemptCount + 1,
      last_attempt_at: now,
      channel: 'telegram',
    })
    .eq('id', event.id)
    .eq('status', 'pending')
    .eq('attempt_count', event.attemptCount);
  query = event.lastAttemptAt
    ? query.eq('last_attempt_at', event.lastAttemptAt)
    : query.is('last_attempt_at', null);
  const { data, error } = await query.select('*').maybeSingle();
  if (error) throw new JobNotificationEventDataError();
  return data ? mapEvent(data) : null;
}

export async function listRecentJobNotificationEvents(limit = 5): Promise<JobNotificationEvent[]> {
  return (await listRecentJobNotificationEventsWithJobTitle(limit)).map((row) => {
    const event: JobNotificationEvent & { jobTitle?: string | null } = { ...row };
    delete event.jobTitle;
    return event;
  });
}

/**
 * Recent events with the title of their job, joined by PostgREST through the `job_id` foreign
 * key in the same request: each event keeps its own job, with no second read by id list.
 */
export async function listRecentJobNotificationEventsWithJobTitle(
  limit = 5,
): Promise<Array<JobNotificationEvent & { jobTitle: string | null }>> {
  const { data, error } = await getSupabaseServerClient()
    .from('job_notification_events')
    .select('*, jobs(title)')
    .order('created_at', { ascending: false })
    .order('id', { ascending: true })
    .limit(limit);
  if (error) throw new JobNotificationEventDataError();
  return (data ?? []).map((row) => ({
    ...mapEvent(row),
    // The app's hand-written Database type has no relationships; the FK exists in the schema.
    jobTitle: (row.jobs as unknown as { title: string } | null)?.title ?? null,
  }));
}

export async function markJobNotificationEventDelivered(
  event: Pick<JobNotificationEvent, 'id' | 'attemptCount'>,
): Promise<void> {
  const now = new Date().toISOString();
  const { data, error } = await getSupabaseServerClient()
    .from('job_notification_events')
    .update({
      status: 'delivered',
      channel: 'telegram',
      delivered_at: now,
      last_attempt_at: now,
      error_classification: null,
    })
    .eq('id', event.id)
    .eq('status', 'pending')
    .eq('attempt_count', event.attemptCount)
    .select('id')
    .maybeSingle();
  if (error || !data) throw new JobNotificationEventDataError();
}

/**
 * Finalizes an event which can no longer be delivered. The attempt count is
 * the lease token: a worker whose lease expired cannot terminally update a
 * newer worker's claim.
 */
export async function markJobNotificationEventSkipped(
  event: Pick<JobNotificationEvent, 'id' | 'attemptCount'>,
  errorClassification: JobNotificationErrorClassification | null = null,
): Promise<void> {
  const { data, error } = await getSupabaseServerClient()
    .from('job_notification_events')
    .update({
      status: 'skipped',
      error_classification: errorClassification,
    })
    .eq('id', event.id)
    .eq('status', 'pending')
    .eq('attempt_count', event.attemptCount)
    .select('id')
    .maybeSingle();
  if (error || !data) throw new JobNotificationEventDataError();
}

export async function recordJobNotificationEventFailure(
  event: Pick<JobNotificationEvent, 'id' | 'attemptCount'>,
  errorClassification: JobNotificationErrorClassification,
): Promise<void> {
  const { data, error } = await getSupabaseServerClient()
    .from('job_notification_events')
    .update({
      status: event.attemptCount >= 3 ? 'failed' : 'pending',
      channel: 'telegram',
      last_attempt_at: new Date().toISOString(),
      error_classification: errorClassification,
    })
    .eq('id', event.id)
    .eq('status', 'pending')
    .eq('attempt_count', event.attemptCount)
    .select('id')
    .maybeSingle();
  if (error || !data) throw new JobNotificationEventDataError();
}
