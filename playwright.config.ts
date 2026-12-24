import { defineConfig, devices } from '@playwright/test';

import { e2eSecrets, fakeTelegramUrl } from './e2e/support/e2e-env';
import { readLocalSupabase } from './e2e/support/local-supabase';

const supabase = readLocalSupabase();
const port = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://127.0.0.1:${port}`;
const fakeGeminiUrl = `http://127.0.0.1:${Number(process.env.FAKE_GEMINI_PORT ?? 3199)}`;

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  // `github` turns each failure into an annotation, so the failing test is named on the run page.
  reporter: process.env.CI ? [['list'], ['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, locale: 'pt-BR', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // Local fake of the Gemini endpoint; the real API is never called by E2E.
      command: 'node e2e/support/fake-gemini.mjs',
      url: `${fakeGeminiUrl}/health`,
      reuseExistingServer: false,
    },
    {
      // Local fake of the Telegram Bot API; no message ever leaves the machine.
      command: 'node e2e/support/fake-telegram.mjs',
      url: `${fakeTelegramUrl}/health`,
      reuseExistingServer: false,
    },
    {
      command: `npx next dev --port ${port} --hostname 127.0.0.1`,
      url: `${baseURL}/login`,
      // Never reuse a server: one already running could point at another database.
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: supabase.apiUrl,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: supabase.anonKey,
        SUPABASE_SERVICE_ROLE_KEY: supabase.serviceRoleKey,
        NEXT_PUBLIC_APP_URL: baseURL,
        // Defined-but-empty values win over .env.local, so no external service is reachable.
        // Gemini points at the local fake above (accepted only for loopback hosts, outside production).
        GEMINI_API_KEY: 'e2e-fake-key',
        GEMINI_BASE_URL: fakeGeminiUrl,
        GEMINI_MODEL: 'e2e-fake-model',
        TAVILY_API_KEY: '',
        // Telegram points at the local fake above (loopback only, outside production).
        TELEGRAM_BOT_TOKEN: 'e2e-fake-token',
        TELEGRAM_BOT_USERNAME: e2eSecrets.botUsername,
        TELEGRAM_WEBHOOK_SECRET: e2eSecrets.webhook,
        TELEGRAM_API_BASE_URL: fakeTelegramUrl,
        SCHEDULER_SECRET: '',
        NOTIFICATION_WORKER_SECRET: e2eSecrets.worker,
      },
    },
  ],
});
