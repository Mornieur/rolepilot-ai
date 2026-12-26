'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import type {
  ApplicationKitActionState,
  KitResumeEditState,
} from '@/features/application-kit/action-state';
import { kitSteps, shapeKitInsights } from '@/features/application-kit/insights';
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
  saveKitResumeEdit,
  tryLockApplicationKit,
} from '@/features/application-kit/server/kits';
import {
  getLatestAiAnalysis,
  JobAiAnalysisDataError,
} from '@/features/ai-job-analysis/server/job-ai-analyses';
import { AuthenticationRequiredError, requireCurrentUser } from '@/features/auth/server/auth';
import { getTargetCompanyById } from '@/features/companies/server/target-companies';
import { evaluateJob } from '@/features/job-evaluation/evaluate';
import { isJobVisibleToProfile } from '@/features/jobs/server/job-mapper';
import { getPersistedJobById } from '@/features/jobs/server/persisted-jobs';
import {
  getLatestResearchDossier,
  OpportunityResearchDataError,
} from '@/features/opportunity-intelligence/server/dossiers';
import { listCandidateProfilesForUser } from '@/features/profiles/server/candidate-profiles';
import { RESUME_MAX_CHARS, RESUME_MIN_CHARS } from '@/features/resume/schema';
import { getResume, ResumeDataError } from '@/features/resume/server/resumes';

const kitRequest = z.object({
  profileId: z.uuid(),
  jobId: z.uuid(),
  requestId: z.uuid(),
  questions: z.string().max(KIT_MAX_QUESTIONS_INPUT).optional(),
});

const kitResumeEdit = z.object({
  kitId: z.uuid(),
  profileId: z.uuid(),
  jobId: z.uuid(),
  restore: z.boolean(),
  content: z
    .string()
    .trim()
    .min(RESUME_MIN_CHARS, `Escreva pelo menos ${RESUME_MIN_CHARS} caracteres.`)
    .max(RESUME_MAX_CHARS, `Use até ${RESUME_MAX_CHARS.toLocaleString('pt-BR')} caracteres.`)
    .refine((value) => !value.includes('\u0000'), 'O texto tem caracteres inválidos.')
    .nullable(),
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
    const profile = profiles.find((candidate) => candidate.id === profileId);
    if (!profile) return unavailable;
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

    const [analysis, dossier] = await Promise.all([
      getLatestAiAnalysis(profileId, jobId),
      getLatestResearchDossier(profileId, jobId),
    ]);
    const canAnalyze = evaluateJob(profile, job).eligible;
    const missing = kitSteps({ analysis, dossier, canAnalyze }).filter((step) => !step.done);
    if (missing.length) {
      const names = { analysis: 'a análise da vaga', research: 'a pesquisa da empresa' };
      return {
        status: 'error',
        message: `Faça primeiro ${missing.map((step) => names[step.id]).join(' e ')}, acima nesta página.`,
      };
    }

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
        displayName: user.displayName,
        insights: shapeKitInsights({ analysis, dossier }),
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
      error instanceof JobAiAnalysisDataError ||
      error instanceof OpportunityResearchDataError ||
      error instanceof ResumeDataError
    )
      return { status: 'error', message: error.message };
    return {
      status: 'error',
      message: 'Não foi possível gerar o kit. Tente novamente.',
    };
  }
}

/**
 * Saves the person's review of one job résumé, or restores the generated text. The base résumé
 * and the generated version stay as they are; Gemini is not called.
 */
export async function saveKitResumeAction(
  _: KitResumeEditState,
  formData: FormData,
): Promise<KitResumeEditState> {
  try {
    const user = await requireCurrentUser();
    const restore = formData.get('restore') === '1';
    const parsed = kitResumeEdit.safeParse({
      kitId: formData.get('kitId'),
      profileId: formData.get('profileId'),
      jobId: formData.get('jobId'),
      restore,
      content: restore ? null : formData.get('content'),
    });
    if (!parsed.success) {
      const message = parsed.error.flatten().fieldErrors.content?.[0];
      return { status: 'error', message: message ?? 'Não foi possível ler o pedido.' };
    }
    const { kitId, profileId, jobId, content } = parsed.data;
    if (!restore && content === null)
      return { status: 'error', message: 'Não foi possível ler o pedido.' };
    const profiles = await listCandidateProfilesForUser(user);
    if (!profiles.some((profile) => profile.id === profileId)) return unavailable;
    const job = await getPersistedJobById(jobId);
    if (!job || !isJobVisibleToProfile(job, profileId)) return unavailable;
    const kit = await saveKitResumeEdit(kitId, profileId, jobId, content);
    if (!kit) return { status: 'error', message: 'Currículo da vaga indisponível.' };
    revalidatePath(`/opportunities/${jobId}`);
    return {
      status: 'success',
      message: restore ? 'Versão gerada restaurada.' : 'Alterações salvas neste currículo da vaga.',
      kit,
    };
  } catch (error) {
    if (error instanceof AuthenticationRequiredError || error instanceof ApplicationKitDataError)
      return { status: 'error', message: error.message };
    return { status: 'error', message: 'A edição não pôde ser salva. Tente novamente.' };
  }
}
