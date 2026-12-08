'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import type {
  ApplicationNotesActionState,
  ApplicationStageActionState,
} from '@/features/applications/action-state';
import {
  changeApplicationStage,
  getTrackedApplication,
  saveApplicationNotes,
  undoApplicationStage,
  type ApplicationStageResult,
} from '@/features/applications/server/applications';
import { APPLICATION_NOTES_MAX, applicationStages } from '@/features/applications/types';
import { AuthenticationRequiredError, requireCurrentUser } from '@/features/auth/server/auth';
import { isJobVisibleToProfile } from '@/features/jobs/server/job-mapper';
import { getPersistedJobById } from '@/features/jobs/server/persisted-jobs';
import { listCandidateProfilesForUser } from '@/features/profiles/server/candidate-profiles';

const notFound = { status: 'error', message: 'Candidatura não encontrada.' } as const;
const failure = { status: 'error', message: 'Não foi possível salvar. Tente novamente.' } as const;

const target = z.object({ profileId: z.uuid(), jobId: z.uuid() });
const stage = z.enum(applicationStages);
const changeRequest = target.extend({
  stage,
  expectedStage: stage,
  requestId: z.uuid(),
});
const undoRequest = target.extend({ expectedStage: stage, requestId: z.uuid() });
const notesRequest = target.extend({
  notes: z.string().trim().max(APPLICATION_NOTES_MAX),
});

/** Session, profile ownership and the job's visibility to that profile, in this order. */
async function authorize(profileId: string, jobId: string) {
  const user = await requireCurrentUser();
  const profiles = await listCandidateProfilesForUser(user);
  if (!profiles.some((profile) => profile.id === profileId)) return false;
  const job = await getPersistedJobById(jobId);
  return Boolean(job && isJobVisibleToProfile(job, profileId));
}

async function persistedStageState(
  profileId: string,
  jobId: string,
  result: ApplicationStageResult,
  successMessage: string,
): Promise<ApplicationStageActionState> {
  if (result.outcome === 'not_found') return notFound;
  const current = await getTrackedApplication(profileId, jobId);
  if (!current) return notFound;
  const state = { stage: current.stage, events: current.events, canUndo: current.canUndo };
  if (result.outcome === 'conflict')
    return {
      status: 'error',
      message: 'A etapa mudou em outra aba. Mostramos a versão atual.',
      ...state,
    };
  if (result.outcome === 'nothing_to_undo')
    return { status: 'error', message: 'Não há mudança para desfazer.', ...state };
  revalidatePath('/applications');
  return { status: 'success', message: successMessage, ...state };
}

function failed(error: unknown): { status: 'error'; message: string } {
  return error instanceof AuthenticationRequiredError
    ? { status: 'error', message: error.message }
    : failure;
}

/** Moves an application to another stage. `expectedStage` guards against a stale tab. */
export async function changeApplicationStageAction(
  _: ApplicationStageActionState,
  formData: FormData,
): Promise<ApplicationStageActionState> {
  try {
    const parsed = changeRequest.safeParse({
      profileId: formData.get('profileId'),
      jobId: formData.get('jobId'),
      stage: formData.get('stage'),
      expectedStage: formData.get('expectedStage'),
      requestId: formData.get('requestId'),
    });
    if (!parsed.success) {
      await requireCurrentUser();
      return failure;
    }
    const { profileId, jobId } = parsed.data;
    if (!(await authorize(profileId, jobId))) return notFound;
    const result = await changeApplicationStage(
      profileId,
      jobId,
      parsed.data.stage,
      parsed.data.expectedStage,
      parsed.data.requestId,
    );
    return await persistedStageState(profileId, jobId, result, 'Etapa atualizada.');
  } catch (error) {
    return failed(error);
  }
}

/** Reverts the newest stage change that has not been reverted yet. */
export async function undoApplicationStageAction(
  _: ApplicationStageActionState,
  formData: FormData,
): Promise<ApplicationStageActionState> {
  try {
    const parsed = undoRequest.safeParse({
      profileId: formData.get('profileId'),
      jobId: formData.get('jobId'),
      expectedStage: formData.get('expectedStage'),
      requestId: formData.get('requestId'),
    });
    if (!parsed.success) {
      await requireCurrentUser();
      return failure;
    }
    const { profileId, jobId } = parsed.data;
    if (!(await authorize(profileId, jobId))) return notFound;
    const result = await undoApplicationStage(
      profileId,
      jobId,
      parsed.data.expectedStage,
      parsed.data.requestId,
    );
    return await persistedStageState(profileId, jobId, result, 'Última mudança desfeita.');
  } catch (error) {
    return failed(error);
  }
}

export async function saveApplicationNotesAction(
  _: ApplicationNotesActionState,
  formData: FormData,
): Promise<ApplicationNotesActionState> {
  try {
    const parsed = notesRequest.safeParse({
      profileId: formData.get('profileId'),
      jobId: formData.get('jobId'),
      notes: formData.get('notes') ?? '',
    });
    if (!parsed.success) {
      await requireCurrentUser();
      const tooLong = parsed.error.issues.some((issue) => issue.path[0] === 'notes');
      return tooLong
        ? {
            status: 'error',
            message: `As notas podem ter até ${APPLICATION_NOTES_MAX.toLocaleString('pt-BR')} caracteres.`,
          }
        : failure;
    }
    const { profileId, jobId } = parsed.data;
    if (!(await authorize(profileId, jobId))) return notFound;
    // Notes belong to an application: without one there is nothing to attach them to.
    if (!(await getTrackedApplication(profileId, jobId))) return notFound;
    const notes = await saveApplicationNotes(profileId, jobId, parsed.data.notes);
    if (notes === null) return notFound;
    revalidatePath('/applications');
    return { status: 'success', message: 'Notas salvas.', notes };
  } catch (error) {
    return failed(error);
  }
}
