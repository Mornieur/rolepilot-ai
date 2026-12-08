import 'server-only';

import { createHash, timingSafeEqual } from 'node:crypto';

import { z } from 'zod';

import { getSupabaseServerClient } from '@/features/profiles/server/supabase';
import { hashTelegramCode } from '@/features/telegram-link/server/links';
import {
  TELEGRAM_START_CODE_PATTERN,
  telegramLinkOutcomes,
  type TelegramLinkOutcome,
} from '@/features/telegram-link/types';

/** Only the fields the bot needs; anything else in the update is ignored. */
const updateSchema = z.object({
  update_id: z.number().int(),
  message: z
    .object({
      text: z.string().optional(),
      chat: z.object({ id: z.number().int(), type: z.string() }),
    })
    .optional(),
});

export const telegramBotReplies = {
  linked:
    'Pronto! Este chat agora recebe as novas vagas dos seus perfis no RolePilot. Para parar, desvincule em Configurações.',
  already_linked: 'Este chat já está vinculado à sua conta. Nada a fazer.',
  expired: 'Este link expirou. Volte a Configurações no RolePilot e gere um novo.',
  invalid: 'Link inválido ou já usado. Gere um novo em Configurações no RolePilot.',
  chat_taken:
    'Este Telegram já está ligado a outra conta do RolePilot. Desvincule lá primeiro e tente de novo.',
  group: 'Só funciono em conversa privada. Abra uma conversa direta comigo.',
  missingCode:
    'Olá! Para vincular, abra Configurações no RolePilot, toque em Vincular Telegram e use o link gerado.',
} as const;

export type WebhookResult =
  { kind: 'ignore' } | { kind: 'reply'; chatId: number; text: string } | { kind: 'error' };

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest();

/** Constant-time comparison that does not leak the secret's length. */
export function isValidWebhookSecret(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  return timingSafeEqual(sha256(provided), sha256(expected));
}

// "/start", "/start <param>" or "/start@bot <param>" (the latter when started from a group).
const startCommand = /^\/start(?:@[A-Za-z0-9_]+)?(?:\s+(\S+))?\s*$/;

const isOutcome = (value: unknown): value is TelegramLinkOutcome =>
  typeof value === 'string' && (telegramLinkOutcomes as readonly string[]).includes(value);

export async function handleTelegramUpdate(rawBody: string): Promise<WebhookResult> {
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return { kind: 'ignore' };
  }
  const parsed = updateSchema.safeParse(json);
  if (!parsed.success || !parsed.data.message) return { kind: 'ignore' };
  const { update_id: updateId } = parsed.data;
  const { chat, text } = parsed.data.message;
  const reply = (message: string): WebhookResult => ({
    kind: 'reply',
    chatId: chat.id,
    text: message,
  });

  const start = startCommand.exec(text?.trim() ?? '');
  if (!start)
    return chat.type === 'private' ? reply(telegramBotReplies.missingCode) : { kind: 'ignore' };
  // A group must never consume the code: the chat would be linked instead of the private one.
  if (chat.type !== 'private') return reply(telegramBotReplies.group);
  const code = start[1];
  if (!code) return reply(telegramBotReplies.missingCode);
  if (!TELEGRAM_START_CODE_PATTERN.test(code)) return reply(telegramBotReplies.invalid);

  const { data, error } = await getSupabaseServerClient().rpc('consume_telegram_link_code', {
    p_code_hash: hashTelegramCode(code),
    p_chat_id: chat.id,
    p_update_id: updateId,
  });
  if (error || !isOutcome(data)) return { kind: 'error' };
  if (data === 'duplicate_update') return { kind: 'ignore' };
  return reply(telegramBotReplies[data]);
}
