'use server';

import { targetCompanyIdSchema } from '@/features/companies/schemas/target-company';
import {
  getTargetCompanyById,
  TargetCompanyDataError,
} from '@/features/companies/server/target-companies';
import { JobSourceError } from '@/features/job-sources/errors';
import {
  fetchCompanyJobs,
  isCollectableProvider,
  providerLabels,
} from '@/features/job-sources/fetch-company-jobs';
import { PersistedJobDataError } from '@/features/jobs/server/persisted-jobs';
import { runCollection } from '@/features/job-collection/server/run-collection';
import { revalidatePath } from 'next/cache';
import { requireAdmin, requireCurrentUser } from '@/features/auth/server/auth';
import type {
  GreenhouseCollectionActionState,
  GreenhousePreviewActionState,
} from '@/features/job-sources/greenhouse/action-state';

export async function previewGreenhouseJobsAction(
  _: GreenhousePreviewActionState,
  formData: FormData,
): Promise<GreenhousePreviewActionState> {
  requireAdmin(await requireCurrentUser());
  const id = targetCompanyIdSchema.safeParse(formData.get('companyId'));
  if (!id.success) return { status: 'error', message: 'Não foi possível identificar a empresa.' };
  try {
    const company = await getTargetCompanyById(id.data);
    if (!company) return { status: 'error', message: 'A empresa solicitada não foi encontrada.' };
    if (!isCollectableProvider(company.provider))
      return {
        status: 'error',
        message: `A prévia ainda não está disponível para ${providerLabels[company.provider]}.`,
      };
    if (!company.enabled)
      return {
        status: 'error',
        message: 'Ative o monitoramento desta empresa antes de solicitar uma prévia.',
      };
    const result = await fetchCompanyJobs(company);
    const requestedAt = new Date().toISOString();
    if (result.jobs.length === 0)
      return {
        status: 'empty',
        message: result.complete
          ? 'Nenhuma vaga publicada foi retornada por este quadro.'
          : 'Nenhuma vaga pôde ser lida por completo neste quadro. Tente novamente mais tarde.',
        total: result.total,
        skippedJobs: result.skippedJobs,
        requestedAt,
      };
    return {
      status: 'success',
      jobs: result.jobs,
      total: result.total,
      skippedJobs: result.skippedJobs,
      requestedAt,
    };
  } catch (error) {
    if (error instanceof JobSourceError || error instanceof TargetCompanyDataError)
      return { status: 'error', message: error.message };
    return {
      status: 'error',
      message: 'Não foi possível solicitar a prévia. Tente novamente.',
    };
  }
}

export async function saveGreenhouseJobsAction(
  _: GreenhouseCollectionActionState,
  formData: FormData,
): Promise<GreenhouseCollectionActionState> {
  requireAdmin(await requireCurrentUser());
  const id = targetCompanyIdSchema.safeParse(formData.get('companyId'));
  if (!id.success) return { status: 'error', message: 'Não foi possível identificar a empresa.' };
  const startedAt = new Date().toISOString();
  try {
    const company = await getTargetCompanyById(id.data);
    if (!company) return { status: 'error', message: 'A empresa solicitada não foi encontrada.' };
    if (!company.enabled)
      return {
        status: 'error',
        message: 'Ative o monitoramento desta empresa antes de salvar vagas.',
      };
    if (!isCollectableProvider(company.provider))
      return {
        status: 'error',
        message: `A coleta ainda não está disponível para ${providerLabels[company.provider]}.`,
      };
    const run = await runCollection('manual', company.id);
    const result = run.companies[0];
    if (!result || result.status !== 'success') throw new PersistedJobDataError();
    revalidatePath('/');
    revalidatePath('/jobs');
    revalidatePath(`/companies/${company.id}/jobs-preview`);
    return {
      status: 'success',
      message: 'Vagas coletadas salvas.',
      result: {
        ...result,
        companyId: company.id,
        provider: company.provider,
        startedAt,
        completedAt: run.finishedAt,
        jobs: [],
      },
    };
  } catch (error) {
    if (
      error instanceof JobSourceError ||
      error instanceof TargetCompanyDataError ||
      error instanceof PersistedJobDataError
    )
      return { status: 'error', message: error.message };
    return {
      status: 'error',
      message: 'Não foi possível salvar as vagas coletadas. Tente novamente.',
    };
  }
}
