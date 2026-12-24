'use server';
import {
  JobStatusDataError,
  getApplicationStage,
  saveStatus,
  undoStatus,
} from '@/features/job-actions/server/job-statuses';
import { jobStatusInputSchema, undoJobStatusInputSchema } from '@/features/job-actions/schema';
import { jobDecisionLabels } from '@/features/job-actions/status-presentation';
import { getCandidateProfileById } from '@/features/profiles/server/candidate-profiles';
import { getPersistedJobById } from '@/features/jobs/server/persisted-jobs';
import { isJobVisibleToProfile } from '@/features/jobs/server/job-mapper';
import { AuthorizationError, requireCurrentUser } from '@/features/auth/server/auth';
import { getSupabaseServerClient } from '@/features/profiles/server/supabase';
import type { JobStatusActionState } from '@/features/job-actions/action-state';
type ActionUser = Awaited<ReturnType<typeof requireCurrentUser>>;

/** Profile and job exist, the job is visible to the profile, and the profile is the user's. */
async function authorizeDecision(
  user: ActionUser,
  profileId: string,
  jobId: string,
): Promise<JobStatusActionState | null> {
  const [profile, job] = await Promise.all([
    getCandidateProfileById(profileId),
    getPersistedJobById(jobId),
  ]);
  if (!profile || !job || !isJobVisibleToProfile(job, profile.id))
    return { status: 'error', message: 'O perfil ou a vaga não foi encontrado.' };
  const ownership = await getSupabaseServerClient()
    .from('candidate_profiles')
    .select('user_id')
    .eq('id', profileId)
    .maybeSingle();
  if (!ownership.data || (user.role !== 'admin' && ownership.data.user_id !== user.id))
    throw new AuthorizationError();
  return null;
}

const undoneMessages = {
  saved: 'Removida dos salvos.',
  ignored: 'Ignorar desfeito.',
  rejected: '“Não tenho interesse” desfeito.',
  applied: 'Marcação de candidatura desfeita.',
} as const;

/**
 * Reverts the active decision to "sem decisão". `expected` is the decision the person saw: if
 * it changed meanwhile nothing is undone and the current one is returned. Undoing `applied`
 * when an application exists asks for confirmation first and never touches the application.
 */
export async function undoJobStatusAction(
  _: JobStatusActionState,
  formData: FormData,
): Promise<JobStatusActionState> {
  const user = await requireCurrentUser();
  const parsed = undoJobStatusInputSchema.safeParse({
    profileId: formData.get('profileId'),
    jobId: formData.get('jobId'),
    expected: formData.get('expected'),
    confirmed: formData.get('confirmed') ?? undefined,
  });
  if (!parsed.success) return { status: 'error', message: 'A decisão da vaga é inválida.' };
  const { profileId, jobId, expected, confirmed } = parsed.data;
  try {
    const denied = await authorizeDecision(user, profileId, jobId);
    if (denied) return denied;
    if (expected === 'applied' && !confirmed) {
      const stage = await getApplicationStage(profileId, jobId);
      if (stage) return { status: 'confirm', current: 'applied', applicationStage: stage };
    }
    const result = await undoStatus(profileId, jobId, expected);
    if (result.outcome === 'changed')
      return {
        status: 'error',
        current: result.status,
        message: `A decisão mudou antes deste pedido: agora está “${jobDecisionLabels[result.status]}”. Nada foi desfeito.`,
      };
    return { status: 'success', current: 'new', message: undoneMessages[expected] };
  } catch (error) {
    return {
      status: 'error',
      message:
        error instanceof JobStatusDataError
          ? error.message
          : 'Não foi possível desfazer a decisão. Nada mudou.',
    };
  }
}

export async function saveJobStatusAction(
  _: JobStatusActionState,
  formData: FormData,
): Promise<JobStatusActionState> {
  const user = await requireCurrentUser();
  const parsed = jobStatusInputSchema.safeParse({
    profileId: formData.get('profileId'),
    jobId: formData.get('jobId'),
    status: formData.get('status'),
    notes: formData.get('notes') || undefined,
  });
  if (!parsed.success) return { status: 'error', message: 'A decisão da vaga é inválida.' };
  try {
    const denied = await authorizeDecision(user, parsed.data.profileId, parsed.data.jobId);
    if (denied) return denied;
    const result = await saveStatus(
      parsed.data.profileId,
      parsed.data.jobId,
      parsed.data.status,
      parsed.data.notes,
    );
    return {
      status: 'success',
      current: result.status,
      message:
        parsed.data.status === 'applied'
          ? 'Candidatura incluída no acompanhamento.'
          : 'Decisão salva.',
    };
  } catch (error) {
    return {
      status: 'error',
      message:
        error instanceof JobStatusDataError ? error.message : 'Não foi possível salvar a decisão.',
    };
  }
}
