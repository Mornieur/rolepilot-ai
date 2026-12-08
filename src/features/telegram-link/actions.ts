'use server';

import { revalidatePath } from 'next/cache';

import { AuthenticationRequiredError, requireCurrentUser } from '@/features/auth/server/auth';
import type { TelegramLinkActionState } from '@/features/telegram-link/action-state';
import {
  createTelegramLinkCode,
  getTelegramLinkStatus,
  isTelegramAvailable,
  unlinkTelegram,
} from '@/features/telegram-link/server/links';

// Every action acts on the signed-in user only; nothing is read from the form.
const notConfigured = 'O Telegram não está configurado neste ambiente.';

async function currentStatus(userId: string) {
  return getTelegramLinkStatus(userId).catch(() => undefined);
}

function failure(error: unknown, fallback: string): TelegramLinkActionState {
  if (error instanceof AuthenticationRequiredError)
    return { status: 'error', message: 'Faça login para vincular o Telegram.' };
  return { status: 'error', message: fallback };
}

export async function createTelegramLinkAction(
  _previous: TelegramLinkActionState,
  _formData: FormData,
): Promise<TelegramLinkActionState> {
  void _previous;
  void _formData;
  const fallback = 'Não foi possível gerar o link. Tente de novo.';
  let userId: string | undefined;
  try {
    const user = await requireCurrentUser();
    userId = user.id;
    if (!isTelegramAvailable())
      return { status: 'error', message: notConfigured, linkStatus: await currentStatus(user.id) };
    const link = await createTelegramLinkCode(user.id);
    revalidatePath('/settings');
    return {
      status: 'success',
      message:
        'Este link vale por 10 minutos e funciona uma vez. Gerar um novo cancela o anterior.',
      link,
      linkStatus: await currentStatus(user.id),
    };
  } catch (error) {
    const state = failure(error, fallback);
    return userId ? { ...state, linkStatus: await currentStatus(userId) } : state;
  }
}

export async function unlinkTelegramAction(
  _previous: TelegramLinkActionState,
  _formData: FormData,
): Promise<TelegramLinkActionState> {
  void _previous;
  void _formData;
  let userId: string | undefined;
  try {
    const user = await requireCurrentUser();
    userId = user.id;
    await unlinkTelegram(user.id);
    revalidatePath('/settings');
    return {
      status: 'success',
      message: 'Telegram desvinculado. Os envios foram interrompidos.',
      linkStatus: await currentStatus(user.id),
    };
  } catch (error) {
    const state = failure(error, 'Não foi possível desvincular o Telegram. Tente de novo.');
    return userId ? { ...state, linkStatus: await currentStatus(userId) } : state;
  }
}

export async function refreshTelegramStatusAction(
  _previous: TelegramLinkActionState,
  _formData: FormData,
): Promise<TelegramLinkActionState> {
  void _previous;
  void _formData;
  try {
    const user = await requireCurrentUser();
    const linkStatus = await getTelegramLinkStatus(user.id);
    revalidatePath('/settings');
    return {
      status: 'success',
      message: linkStatus.linked
        ? 'Telegram vinculado. Você receberá as novas vagas dos seus perfis.'
        : 'Ainda não vinculado. Toque em Iniciar no Telegram e atualize.',
      linkStatus,
    };
  } catch (error) {
    return failure(error, 'Não foi possível verificar o Telegram. Tente de novo.');
  }
}
