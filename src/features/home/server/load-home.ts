import 'server-only';

import type { DataClient } from '@/features/auth/server/user-client';
import { listStatusCountsByProfile } from '@/features/job-actions/server/job-statuses';
import { listPersistedJobs } from '@/features/jobs/server/persisted-jobs';
import { loadOpportunityInbox } from '@/features/opportunity-inbox/server/load-opportunity-inbox';
import { loadSection, type Section } from '@/lib/diagnostics';
import type { CandidateProfile, JobUserStatus } from '@/types/domain';

/**
 * Início numbers, all from the database. Universe of each one:
 * - `activeJobs` / `closedJobs`: jobs visible to the profile (collected + its manual jobs),
 *   open vs closed at the source as RolePilot last confirmed;
 * - `inbox`: the Caixa summary for the profile (active and compatible jobs), same function as
 *   /inbox so the numbers always match;
 * - `decisions`: the profile's decisions on its active jobs only.
 */
export type HomeProfileSummary = {
  activeJobs: number;
  closedJobs: number;
  /** Active jobs absent from the latest complete collection, awaiting the closure rule. */
  activeAwaitingConfirmation: number;
  inbox: { compatible: number; new: number; saved: number; excellent: number };
  decisions: Record<Exclude<JobUserStatus, 'new'>, number>;
};

export type HomeCollection = {
  /** Latest finished run, null when no collection has finished yet. */
  lastFinished: { finishedAt: string; status: string; trigger: string } | null;
} | null;

export async function loadHomeProfileSummary(
  profile: CandidateProfile,
  client: DataClient,
): Promise<Section<HomeProfileSummary>> {
  return loadSection('carregar o resumo do perfil', async () => {
    const jobs = await listPersistedJobs({ profileId: profile.id, client });
    const active = jobs.filter((job) => job.isActive ?? true);
    const [inbox, counts] = await Promise.all([
      loadOpportunityInbox(profile, new Date(), client),
      listStatusCountsByProfile(profile.id, client, new Set(active.map((job) => job.id))),
    ]);
    return {
      activeJobs: active.length,
      closedJobs: jobs.length - active.length,
      activeAwaitingConfirmation: active.filter((job) => (job.missingSuccessfulRuns ?? 0) > 0)
        .length,
      inbox: inbox.summary,
      decisions: {
        saved: counts.saved,
        applied: counts.applied,
        ignored: counts.ignored,
        rejected: counts.rejected,
      },
    } satisfies HomeProfileSummary;
  });
}

/** collection_runs is readable by any signed-in person (RLS: collection_runs_select_authenticated). */
export async function loadLastCollection(client: DataClient): Promise<Section<HomeCollection>> {
  return loadSection('carregar a última coleta', async () => {
    const { data, error } = await client
      .from('collection_runs')
      .select('finished_at,status,trigger')
      .not('finished_at', 'is', null)
      .order('finished_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return {
      lastFinished: data?.finished_at
        ? { finishedAt: data.finished_at, status: data.status, trigger: data.trigger }
        : null,
    };
  });
}
