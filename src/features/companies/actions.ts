'use server';

import { revalidatePath } from 'next/cache';
import { AuthorizationError, requireAdmin, requireCurrentUser } from '@/features/auth/server/auth';

import {
  parseTargetCompanyFormData,
  targetCompanyIdSchema,
} from '@/features/companies/schemas/target-company';
import {
  createTargetCompany,
  deleteTargetCompany,
  setTargetCompanyEnabled,
  TargetCompanyDataError,
  updateTargetCompany,
} from '@/features/companies/server/target-companies';
import type { CompanyActionState } from '@/features/companies/action-state';

function validationState(error: {
  flatten: () => { fieldErrors: Record<string, string[] | undefined> };
}): CompanyActionState {
  return {
    status: 'error',
    message: 'Corrija os campos destacados.',
    fieldErrors: error.flatten().fieldErrors,
  };
}
function dataErrorState(error: unknown): CompanyActionState {
  if (error instanceof AuthorizationError) return { status: 'error', message: error.message };
  return error instanceof TargetCompanyDataError
    ? { status: 'error', message: error.message }
    : { status: 'error', message: 'Não foi possível salvar a empresa. Tente novamente.' };
}
function refreshCompanyViews() {
  revalidatePath('/');
  revalidatePath('/companies');
}

export async function createTargetCompanyAction(
  _: CompanyActionState,
  formData: FormData,
): Promise<CompanyActionState> {
  requireAdmin(await requireCurrentUser());
  const parsed = parseTargetCompanyFormData(formData);
  if (!parsed.success) return validationState(parsed.error);
  try {
    await createTargetCompany(parsed.data);
    refreshCompanyViews();
    return { status: 'success', message: 'Empresa configurada.' };
  } catch (error) {
    return dataErrorState(error);
  }
}

export async function updateTargetCompanyAction(
  _: CompanyActionState,
  formData: FormData,
): Promise<CompanyActionState> {
  requireAdmin(await requireCurrentUser());
  const id = targetCompanyIdSchema.safeParse(formData.get('id'));
  const parsed = parseTargetCompanyFormData(formData);
  if (!id.success) return { status: 'error', message: 'Não foi possível identificar a empresa.' };
  if (!parsed.success) return validationState(parsed.error);
  try {
    await updateTargetCompany(id.data, parsed.data);
    refreshCompanyViews();
    return { status: 'success', message: 'Empresa atualizada.' };
  } catch (error) {
    return dataErrorState(error);
  }
}

export async function deleteTargetCompanyAction(
  _: CompanyActionState,
  formData: FormData,
): Promise<CompanyActionState> {
  requireAdmin(await requireCurrentUser());
  const id = targetCompanyIdSchema.safeParse(formData.get('id'));
  if (!id.success) return { status: 'error', message: 'Não foi possível identificar a empresa.' };
  try {
    await deleteTargetCompany(id.data);
    refreshCompanyViews();
    return { status: 'success', message: 'Empresa excluída.' };
  } catch (error) {
    return dataErrorState(error);
  }
}

export async function setTargetCompanyEnabledAction(
  _: CompanyActionState,
  formData: FormData,
): Promise<CompanyActionState> {
  requireAdmin(await requireCurrentUser());
  const id = targetCompanyIdSchema.safeParse(formData.get('id'));
  const enabled = formData.get('enabled') === 'true';
  if (!id.success) return { status: 'error', message: 'Não foi possível identificar a empresa.' };
  try {
    await setTargetCompanyEnabled(id.data, enabled);
    refreshCompanyViews();
    return {
      status: 'success',
      message: enabled ? 'Monitoramento ativado.' : 'Monitoramento pausado.',
    };
  } catch (error) {
    return dataErrorState(error);
  }
}
