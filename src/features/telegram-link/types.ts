// E5: each account links its own private Telegram chat. Notifications for a profile go to the chat
// linked by the profile's owner (candidate_profiles.user_id), never to a global chat.

/** A link code is valid for this long and works once; generating another cancels it. */
export const TELEGRAM_LINK_TTL_MINUTES = 10;

/**
 * The deep-link start parameter: up to 64 characters of A-Z, a-z, 0-9, _ and - (Telegram, "Deep
 * linking"). 32 random bytes in base64url give 43 characters.
 */
export const TELEGRAM_START_CODE_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** What the settings page shows. The chat id itself is never sent to the browser. */
export type TelegramLinkStatus = {
  linked: boolean;
  linkedAt: string | null;
  /** False when TELEGRAM_BOT_USERNAME or TELEGRAM_BOT_TOKEN is missing: linking is unavailable. */
  available: boolean;
};

/** Outcomes of consume_telegram_link_code, also used to choose the bot's reply. */
export const telegramLinkOutcomes = [
  'linked',
  'already_linked',
  'expired',
  'invalid',
  'chat_taken',
  'duplicate_update',
] as const;
export type TelegramLinkOutcome = (typeof telegramLinkOutcomes)[number];
