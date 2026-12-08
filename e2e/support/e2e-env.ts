/** Test-only values shared by playwright.config.ts and the specs. None of them is a real secret. */
export const fakeTelegramUrl = `http://127.0.0.1:${Number(process.env.FAKE_TELEGRAM_PORT ?? 3198)}`;

export const e2eSecrets = {
  /** Sent by the specs as X-Telegram-Bot-Api-Secret-Token to /api/telegram/webhook. */
  webhook: 'e2e-webhook-secret',
  /** Bearer token the specs use to run the notification worker. */
  worker: 'e2e-worker-secret',
  botUsername: 'rolepilot_e2e_bot',
} as const;
