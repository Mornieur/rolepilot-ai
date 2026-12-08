import type { TelegramLinkStatus } from '@/features/telegram-link/types';

export type TelegramLinkActionState = {
  status: 'idle' | 'success' | 'error';
  message?: string;
  /** Present after "Vincular Telegram": the deep link to open and when it stops working. */
  link?: { url: string; expiresAt: string };
  /** The persisted state after the action (link, unlink or refresh). */
  linkStatus?: TelegramLinkStatus;
};

export const initialTelegramLinkActionState: TelegramLinkActionState = { status: 'idle' };
