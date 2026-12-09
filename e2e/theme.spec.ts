import { test as base, expect, type Browser, type Page } from '@playwright/test';

import {
  createAccount,
  deleteAccount,
  seedManualJob,
  seedResume,
  signIn,
  type Account,
} from './support/accounts';
import { expectNoAxeViolations } from './support/axe';

const test = base.extend<{ owner: Account }>({
  owner: async ({}, use) => {
    const account = await createAccount('theme');
    await use(account);
    await deleteAccount(account);
  },
});

// The approved canvas (src/lib/design-tokens.ts): #0B1018 dark, #F4F7FA light.
const DARK_BG = 'rgb(11, 16, 24)';
const LIGHT_BG = 'rgb(244, 247, 250)';
const bodyBackground = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const surfaceToken = (page: Page) =>
  page.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue('--rp-surface')
      .trim()
      .toLowerCase(),
  );

/** Without JavaScript, what the server rendered is exactly the first paint. */
async function firstPaint(
  browser: Browser,
  options: { colorScheme: 'light' | 'dark'; cookie?: 'light' | 'dark' },
  baseURL: string,
) {
  const context = await browser.newContext({
    colorScheme: options.colorScheme,
    javaScriptEnabled: false,
  });
  if (options.cookie)
    await context.addCookies([{ name: 'rolepilot-theme', value: options.cookie, url: baseURL }]);
  const page = await context.newPage();
  await page.goto(`${baseURL}/login`);
  const paint = { background: await bodyBackground(page), surface: await surfaceToken(page) };
  await context.close();
  return paint;
}

test('paints the right theme before any script runs', async ({ browser, baseURL }) => {
  expect(await firstPaint(browser, { colorScheme: 'dark' }, baseURL!)).toEqual({
    background: DARK_BG,
    surface: '#151e2e',
  });
  const light = await firstPaint(browser, { colorScheme: 'light' }, baseURL!);
  expect(light.background).toBe(LIGHT_BG);
  expect(['#fff', '#ffffff']).toContain(light.surface);
  // A saved choice wins over the system preference, rendered by the server from the cookie.
  expect(
    (await firstPaint(browser, { colorScheme: 'light', cookie: 'dark' }, baseURL!)).background,
  ).toBe(DARK_BG);
  expect(
    (await firstPaint(browser, { colorScheme: 'dark', cookie: 'light' }, baseURL!)).background,
  ).toBe(LIGHT_BG);
});

test('keeps the chosen theme across reload and navigation, with no hydration error', async ({
  page,
  owner,
}) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(String(error)));
  await signIn(page, owner);
  await page.goto('/inbox');

  const toggle = page.getByRole('button', { name: 'Tema escuro' }).first();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(await bodyBackground(page)).toBe(DARK_BG);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page
    .getByRole('navigation', { name: 'Navegação principal' })
    .getByRole('link', { name: 'Configurações' })
    .click();
  await expect(page).toHaveURL(/\/settings$/);
  expect(await bodyBackground(page)).toBe(DARK_BG);

  await page.getByRole('button', { name: 'Tema escuro' }).first().click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await bodyBackground(page)).toBe(LIGHT_BG);
  expect(errors.filter((text) => /hydrat|did not match/i.test(text))).toEqual([]);
});

for (const theme of ['light', 'dark'] as const)
  test(`main screens meet WCAG AA in the ${theme} theme`, async ({ page, owner, baseURL }) => {
    await page.context().addCookies([{ name: 'rolepilot-theme', value: theme, url: baseURL! }]);
    await seedResume(owner, 'Pessoa Exemplo\n\nExperiência\n- React e TypeScript em produção.');
    const jobId = await seedManualJob(owner, {
      title: 'Frontend Engineer Tema',
      company: 'Acme Tema',
      description: 'React, TypeScript e acessibilidade.',
    });
    await signIn(page, owner);
    for (const path of [
      '/inbox',
      '/jobs/manual',
      `/opportunities/${jobId}`,
      '/profiles/resume',
      '/applications',
      '/settings',
    ]) {
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expectNoAxeViolations(page);
    }
  });
