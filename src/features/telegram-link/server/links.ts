import 'server-only';

import { createHash, randomBytes } from 'node:crypto';

import { getSupabaseServerClient } from '@/features/profiles/server/supabase';
import { TELEGRAM_LINK_TTL_MINUTES, type TelegramLinkStatus } from '@/features/telegram-link/types';

export class TelegramLinkDataError extends Error {
  constructor(message = 'O vínculo com o Telegram está indisponível no momento.') {
    super(message);
  }
}

export const hashTelegramCode = (code: string) =>
  createHash('sha256').update(code, 'utf8').digest('hex');

export const isTelegramAvailable = () =>
  Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_BOT_USERNAME);

export async function getTelegramLinkStatus(userId: string): Promise<TelegramLinkStatus> {
  const { data, error } = await getSupabaseServerClient()
    .from('telegram_links')
    .select('linked_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new TelegramLinkDataError();
  return {
    linked: Boolean(data),
    linkedAt: data?.linked_at ?? null,
    available: isTelegramAvailable(),
  };
}

/** Creates a one-time code (only its hash is stored) and cancels the user's previous ones. */
export async function createTelegramLinkCode(
  userId: string,
): Promise<{ url: string; expiresAt: string }> {
  const username = process.env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, '');
  if (!username || !process.env.TELEGRAM_BOT_TOKEN) throw new TelegramLinkDataError();
  const code = randomBytes(32).toString('base64url');
  const { data, error } = await getSupabaseServerClient().rpc('create_telegram_link_code', {
    p_user_id: userId,
    p_code_hash: hashTelegramCode(code),
    p_ttl_seconds: TELEGRAM_LINK_TTL_MINUTES * 60,
  });
  if (error || !data) throw new TelegramLinkDataError();
  return { url: `https://t.me/${username}?start=${code}`, expiresAt: data };
}

export async function unlinkTelegram(userId: string): Promise<void> {
  const { error } = await getSupabaseServerClient().rpc('unlink_telegram', { p_user_id: userId });
  if (error) throw new TelegramLinkDataError();
}

/**
 * The chat that receives notifications of a profile: the one linked by the profile's owner.
 * A profile without an owner, or an owner without a link, has no recipient.
 */
export async function resolveTelegramRecipient(
  profileId: string,
): Promise<{ chatId: string; linkedAt: string } | null> {
  const client = getSupabaseServerClient();
  const profile = await client
    .from('candidate_profiles')
    .select('user_id')
    .eq('id', profileId)
    .maybeSingle();
  if (profile.error) throw new TelegramLinkDataError();
  const userId = profile.data?.user_id;
  if (!userId) return null;
  const link = await client
    .from('telegram_links')
    .select('chat_id, linked_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (link.error) throw new TelegramLinkDataError();
  return link.data ? { chatId: String(link.data.chat_id), linkedAt: link.data.linked_at } : null;
}

/** The chat linked by this account, for messages addressed to the account itself. */
export async function getLinkedTelegramChatId(userId: string): Promise<string | null> {
  const { data, error } = await getSupabaseServerClient()
    .from('telegram_links')
    .select('chat_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new TelegramLinkDataError();
  return data ? String(data.chat_id) : null;
}
