'use server';

import { AuthenticationRequiredError, requireCurrentUser } from '@/features/auth/server/auth';
import { getSupabaseUserClient } from '@/features/auth/server/user-client';
import { countPrimaryRejections, evaluateJob } from '@/features/job-evaluation/evaluate';
import { listPersistedJobs } from '@/features/jobs/server/persisted-jobs';
import type { ProfileImpactState } from '@/features/profiles/action-state';
import {
  candidateProfileIdSchema,
  parseCandidateProfileFormData,
} from '@/features/profiles/schemas/candidate-profile';
import { toCandidateProfile } from '@/features/profiles/server/profile-mapper';
import type { CandidateProfile } from '@/types/domain';

/**
 * "Ver impacto": evaluates the unsaved form against the active jobs and compares it with the saved
 * profile. Reads only, with the person's session (RLS): another person's profile is not found.
 */
export async function previewProfileImpactAction(
  _: ProfileImpactState,
  formData: FormData,
): Promise<ProfileImpactState> {
  try {
    await requireCurrentUser();
    const parsed = parseCandidateProfileFormData(formData);
    if (!parsed.success)
      return {
        status: 'error',
        message: 'Corrija os campos destacados para ver o impacto.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    const rawId = formData.get('id');
    const id = rawId ? candidateProfileIdSchema.safeParse(rawId) : null;
    if (id && !id.success)
      return { status: 'error', message: 'Não foi possível identificar o perfil.' };
    const client = await getSupabaseUserClient();

    let saved: CandidateProfile | null = null;
    if (id?.success) {
      const { data, error } = await client
        .from('candidate_profiles')
        .select('*')
        .eq('id', id.data)
        .maybeSingle();
      if (error) throw error;
      if (!data) return { status: 'error', message: 'Perfil indisponível.' };
      saved = toCandidateProfile(data);
    }

    const draft: CandidateProfile = { id: saved?.id ?? 'draft', ...parsed.data };
    const jobs = (await listPersistedJobs({ profileId: saved?.id, client })).filter(
      (job) => job.isActive ?? true,
    );
    const draftResults = jobs.map((job) => evaluateJob(draft, job));
    const draftIds = new Set(draftResults.filter((r) => r.eligible).map((r) => r.job.id));
    const savedIds = saved
      ? new Set(jobs.filter((job) => evaluateJob(saved, job).eligible).map((job) => job.id))
      : null;
    return {
      status: 'success',
      message: 'Impacto calculado. Nada foi salvo.',
      impact: {
        activeJobs: jobs.length,
        currentCompatible: savedIds?.size ?? null,
        draftCompatible: draftIds.size,
        newlyCompatible: [...draftIds].filter((jobId) => !savedIds?.has(jobId)).length,
        noLongerCompatible: savedIds
          ? [...savedIds].filter((jobId) => !draftIds.has(jobId)).length
          : 0,
        discardReasons: countPrimaryRejections(draftResults.filter((r) => !r.eligible)).map(
          ({ label, count }) => ({ label, count }),
        ),
      },
    };
  } catch (error) {
    if (error instanceof AuthenticationRequiredError)
      return { status: 'error', message: 'Entre de novo para ver o impacto.' };
    return {
      status: 'error',
      message: 'Não foi possível calcular o impacto agora. Tente novamente.',
    };
  }
}
