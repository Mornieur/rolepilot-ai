'use server';

import { revalidatePath } from 'next/cache';

import { AuthenticationRequiredError, requireCurrentUser } from '@/features/auth/server/auth';
import type { ManualJobActionState } from '@/features/manual-jobs/action-state';
import { parseManualJobFormData } from '@/features/manual-jobs/schema';
import { ManualJobDataError, saveManualJob } from '@/features/manual-jobs/server/manual-jobs';
import { listCandidateProfilesForUser } from '@/features/profiles/server/candidate-profiles';

/**
 * Saves a job the person found on LinkedIn, Indeed or another page. The data comes only from the
 * form; RolePilot makes no request to the original site.
 */
export async function saveManualJobAction(
  _: ManualJobActionState,
  formData: FormData,
): Promise<ManualJobActionState> {
  try {
    const user = await requireCurrentUser();
    const parsed = parseManualJobFormData(formData);
    if (!parsed.success)
      return {
        status: 'error',
        message: 'Revise os campos destacados.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    const profiles = await listCandidateProfilesForUser(user);
    if (!profiles.some((profile) => profile.id === parsed.data.profileId))
      return { status: 'error', message: 'Perfil indisponível.' };
    const saved = await saveManualJob(parsed.data);
    revalidatePath('/jobs/manual');
    revalidatePath('/inbox');
    revalidatePath('/jobs/evaluate');
    return {
      status: 'success',
      outcome: saved.status,
      jobId: saved.job.id,
      profileId: parsed.data.profileId,
      message:
        saved.status === 'monitored'
          ? 'Esta vaga já é coletada do site da empresa. Nada foi duplicado: use a oportunidade existente.'
          : saved.status === 'updated'
            ? 'Esta vaga já estava registrada neste perfil; os dados foram atualizados.'
            : parsed.data.postOnly
              ? 'Publicação salva. Disponibilidade a confirmar: quando achar o anúncio oficial, salve de novo com os dois links.'
              : 'Vaga adicionada ao perfil.',
    };
  } catch (error) {
    if (error instanceof AuthenticationRequiredError)
      return { status: 'error', message: error.message };
    return {
      status: 'error',
      message:
        error instanceof ManualJobDataError
          ? error.message
          : 'Não foi possível salvar a vaga. Tente novamente.',
    };
  }
}
