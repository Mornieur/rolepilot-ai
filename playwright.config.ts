import { defineConfig, devices } from '@playwright/test';

import { readLocalSupabase } from './e2e/support/local-supabase';

const supabase = readLocalSupabase();
const port = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, locale: 'pt-BR', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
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
      GEMINI_API_KEY: '',
      GEMINI_MODEL: '',
      TAVILY_API_KEY: '',
      TELEGRAM_BOT_TOKEN: '',
      TELEGRAM_CHAT_ID: '',
      SCHEDULER_SECRET: '',
      NOTIFICATION_WORKER_SECRET: '',
    },
  },
});
