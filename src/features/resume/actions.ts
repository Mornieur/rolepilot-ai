'use server';

import { revalidatePath } from 'next/cache';

import { AuthenticationRequiredError, requireCurrentUser } from '@/features/auth/server/auth';
import { listCandidateProfilesForUser } from '@/features/profiles/server/candidate-profiles';
import type { ResumeActionState } from '@/features/resume/action-state';
import { parseResumeFormData } from '@/features/resume/schema';
import { ResumeDataError, saveResume } from '@/features/resume/server/resumes';

/**
 * Saves the base résumé the person reviewed and confirmed. The text is validated again here;
 * an imported PDF never reaches the server, only the confirmed text does.
 */
export async function saveResumeAction(
  _: ResumeActionState,
  formData: FormData,
): Promise<ResumeActionState> {
  try {
    const user = await requireCurrentUser();
    const parsed = parseResumeFormData(formData);
    if (!parsed.success)
      return {
        status: 'error',
        message: 'Revise os campos destacados.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    const profiles = await listCandidateProfilesForUser(user);
    if (!profiles.some((profile) => profile.id === parsed.data.profileId))
      return { status: 'error', message: 'Perfil indisponível.' };
    const saved = await saveResume(parsed.data);
    revalidatePath('/profiles/resume');
    return {
      status: 'success',
      message: 'Currículo salvo.',
      savedAt: saved.updatedAt,
      content: saved.content,
    };
  } catch (error) {
    if (error instanceof AuthenticationRequiredError || error instanceof ResumeDataError)
      return { status: 'error', message: error.message };
    return { status: 'error', message: 'Não foi possível salvar o currículo. Tente novamente.' };
  }
}
