'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import type { ApplicationKitActionState } from '@/features/application-kit/action-state';
import { KIT_MAX_QUESTIONS_INPUT, parseKitQuestions } from '@/features/application-kit/questions';
import { resumeFingerprint } from '@/features/application-kit/resume-structure';
import { APPLICATION_KIT_SCHEMA_VERSION } from '@/features/application-kit/schema';
import {
  ApplicationKitError,
  generateApplicationKit,
} from '@/features/application-kit/server/generate-kit';
import {
  ApplicationKitDataError,
  DuplicateKitRequestError,
  findApplicationKitByRequest,
  insertApplicationKit,
  releaseApplicationKitLock,
  tryLockApplicationKit,
} from '@/features/application-kit/server/kits';
import { AuthenticationRequiredError, requireCurrentUser } from '@/features/auth/server/auth';
import { getTargetCompanyById } from '@/features/companies/server/target-companies';
import { isJobVisibleToProfile } from '@/features/jobs/server/job-mapper';
import { getPersistedJobById } from '@/features/jobs/server/persisted-jobs';
import { listCandidateProfilesForUser } from '@/features/profiles/server/candidate-profiles';
import { getResume, ResumeDataError } from '@/features/resume/server/resumes';

const kitRequest = z.object({
  profileId: z.uuid(),
  jobId: z.uuid(),
  requestId: z.uuid(),
  questions: z.string().max(KIT_MAX_QUESTIONS_INPUT).optional(),
});

const unavailable = { status: 'error', message: 'Vaga ou perfil indisponível.' } as const;

/**
 * Generates an application kit after an explicit click. Session, profile ownership and the job's
 * visibility to that profile are checked before the résumé is read or Gemini is called. Any
 * failure returns an error and leaves the stored kits untouched.
 */
export async function generateApplicationKitAction(
  _: ApplicationKitActionState,
  formData: FormData,
): Promise<ApplicationKitActionState> {
  try {
    const user = await requireCurrentUser();
    const parsed = kitRequest.safeParse({
      profileId: formData.get('profileId'),
      jobId: formData.get('jobId'),
      requestId: formData.get('requestId'),
      questions: formData.get('questions') ?? undefined,
    });
    if (!parsed.success)
      return {
        status: 'error',
        message: `Não foi possível ler o pedido. As perguntas podem ter até ${KIT_MAX_QUESTIONS_INPUT.toLocaleString('pt-BR')} caracteres.`,
      };
    const { profileId, jobId, requestId } = parsed.data;
    const profiles = await listCandidateProfilesForUser(user);
    if (!profiles.some((profile) => profile.id === profileId)) return unavailable;
    const job = await getPersistedJobById(jobId);
    if (!job || !isJobVisibleToProfile(job, profileId)) return unavailable;

    // Same click submitted again (retry, double submit after success): return the stored kit.
    const existing = await findApplicationKitByRequest(requestId, profileId, jobId);
    if (existing) return { status: 'success', message: 'Kit gerado.', kit: existing };

    // A closed job keeps its kits as history but gets no new one (no Gemini call).
    if (job.isActive === false)
      return {
        status: 'error',
        message: 'Esta vaga foi encerrada na fonte. Os kits anteriores continuam no histórico.',
      };

    const resume = await getResume(profileId);
    if (!resume)
      return {
        status: 'error',
        message: 'Este perfil ainda não tem currículo-base. Cadastre-o antes de gerar o kit.',
      };

    const lock = await tryLockApplicationKit(profileId, jobId);
    if (!lock)
      return {
        status: 'error',
        message: 'Já existe uma geração em andamento para esta vaga. Aguarde alguns segundos.',
      };
    try {
      // The same click may have finished between the first check and taking the lock.
      const finished = await findApplicationKitByRequest(requestId, profileId, jobId);
      if (finished) return { status: 'success', message: 'Kit gerado.', kit: finished };
      const company =
        job.companyName ??
        (job.targetCompanyId ? (await getTargetCompanyById(job.targetCompanyId))?.name : null) ??
        null;
      const questions = parseKitQuestions(parsed.data.questions);
      const generated = await generateApplicationKit({
        resumeContent: resume.content,
        job: { title: job.title, company, description: job.descriptionText ?? '' },
        questions,
      });
      const kit = await insertApplicationKit({
        profileId,
        jobId,
        requestId,
        resumeFingerprint: resumeFingerprint(resume.content),
        resumeUpdatedAt: resume.updatedAt,
        questions: questions.map((q) => q.text),
        kit: generated.kit,
        model: generated.model,
        schemaVersion: APPLICATION_KIT_SCHEMA_VERSION,
        latencyMs: generated.latencyMs,
        inputTokens: generated.inputTokens,
        outputTokens: generated.outputTokens,
        totalTokens: generated.totalTokens,
      });
      revalidatePath(`/opportunities/${jobId}`);
      return { status: 'success', message: 'Kit gerado.', kit };
    } catch (error) {
      if (!(error instanceof DuplicateKitRequestError)) throw error;
      const stored = await findApplicationKitByRequest(requestId, profileId, jobId);
      if (stored) return { status: 'success', message: 'Kit gerado.', kit: stored };
      return { status: 'error', message: 'Não foi possível gerar o kit. Tente novamente.' };
    } finally {
      await releaseApplicationKitLock(profileId, jobId, lock).catch(() => undefined);
    }
  } catch (error) {
    if (
      error instanceof AuthenticationRequiredError ||
      error instanceof ApplicationKitError ||
      error instanceof ApplicationKitDataError ||
      error instanceof ResumeDataError
    )
      return { status: 'error', message: error.message };
    return {
      status: 'error',
      message: 'Não foi possível gerar o kit. Tente novamente.',
    };
  }
}
