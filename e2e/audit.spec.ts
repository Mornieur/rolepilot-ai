import { createClient } from '@supabase/supabase-js';
import { test as base, expect, type Page } from '@playwright/test';

import {
  createAccount,
  deleteAccount,
  seedDossier,
  seedManualJob,
  seedResume,
  signIn,
  type Account,
} from './support/accounts';
import { expectNoAxeViolations } from './support/axe';
import { readLocalSupabase } from './support/local-supabase';

/** Every screen, on a phone and a desktop, in both themes, with long content. */
const shots = process.env.E2E_SHOTS_DIR;

const test = base.extend<{ owner: Account }>({
  owner: async ({}, use) => {
    const account = await createAccount('audit');
    await use(account);
    await deleteAccount(account);
  },
});

async function makeAdmin(account: Account) {
  const { apiUrl, serviceRoleKey } = readLocalSupabase();
  const { error } = await createClient(apiUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
    .from('app_users')
    .update({ role: 'admin' })
    .eq('user_id', account.userId);
  if (error) throw error;
}

const long = 'Responsabilidade extensa com acessibilidade, desempenho e colaboração. '.repeat(20);
const unbroken = `https://exemplo.test/${'segmento-muito-longo-'.repeat(12)}`;

async function expectNoHorizontalScroll(page: Page, path: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `horizontal scroll in ${path}`).toBeLessThanOrEqual(0);
}

for (const [device, viewport] of [
  ['phone', { width: 360, height: 740 }],
  ['desktop', { width: 1280, height: 800 }],
] as const)
  for (const theme of ['light', 'dark'] as const)
    test(`every screen works on ${device} in the ${theme} theme`, async ({
      page,
      owner,
      baseURL,
    }) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(String(error)));
      page.on('console', (message) => {
        if (message.type() === 'error') problems.push(message.text());
      });
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.context().addCookies([{ name: 'rolepilot-theme', value: theme, url: baseURL! }]);
      for (const path of ['/login', '/forgot-password', '/reset-password']) {
        await page.goto(path);
        await expectNoAxeViolations(page);
        await expectNoHorizontalScroll(page, path);
      }

      await makeAdmin(owner);
      await seedResume(owner, `Pessoa Exemplo\npessoa@exemplo.test\n\n# Experiência\n- ${long}`);
      const jobId = await seedManualJob(owner, {
        title: 'Senior Frontend Engineer (Remote)',
        company: 'Acme Auditoria',
        description: `React, TypeScript. Remote in Brazil. ${long} ${unbroken}`,
      });
      await seedDossier(owner, jobId);
      await signIn(page, owner);

      // A generated kit, analysis and company research, so the richest version of the job screen is checked.
      await page.goto(`/opportunities/${jobId}?profileId=${owner.profileId}`);
      await page.waitForLoadState('networkidle');
      await page.getByRole('button', { name: 'Analisar com Gemini' }).click();
      const analysis = page.getByRole('region', { name: 'Análise da vaga' });
      await expect(analysis.getByText('Análise salva: atual.')).toBeVisible();
      // Recommendation first, then strengths, gaps and risks, and the interview.
      const order = await analysis.innerText();
      const positions = [
        'Candidatar-se · confiança',
        'Pontos fortes',
        'Lacunas e riscos',
        'Preparação para entrevista',
      ].map((text) => order.indexOf(text));
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
      expect(positions[0]).toBeGreaterThanOrEqual(0);
      await expect(page.getByText(/^Resumo da oportunidade\./)).toBeVisible();

      // The résumé comes last: it needs the analysis and the research.
      await page.getByRole('button', { name: 'Gerar currículo para esta vaga' }).click();
      await expect(page.getByRole('article', { name: 'Versão gerada agora' })).toBeVisible();

      const profile = `profileId=${owner.profileId}`;
      for (const [name, path] of [
        ['inicio', '/'],
        ['caixa', `/inbox?${profile}`],
        ['vagas', '/jobs'],
        ['avaliar', `/jobs/evaluate?${profile}`],
        ['adicionar', `/jobs/manual?${profile}`],
        ['oportunidade', `/opportunities/${jobId}?${profile}`],
        ['candidaturas', `/applications?${profile}`],
        ['perfis', '/profiles'],
        ['curriculo', `/profiles/resume?${profile}`],
        ['empresas', '/companies'],
        ['metricas', '/insights'],
        ['matching', `/insights/matching?${profile}`],
        ['notificacoes', '/insights/notifications'],
        ['configuracoes', '/settings'],
      ]) {
        const response = await page.goto(path);
        expect(response?.status(), path).toBe(200);
        await expect(page.getByRole('main').first()).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await page.waitForLoadState('networkidle');
        await expectNoHorizontalScroll(page, path);
        await expectNoAxeViolations(page);
        if (shots)
          await page.screenshot({
            path: `${shots}/${device}-${theme}-${name}.png`,
            fullPage: true,
          });
        // What starts closed has to work as well.
        const closed = page.getByRole('main').locator('details:not([open])');
        if (await closed.count()) {
          await closed.evaluateAll((all) => all.forEach((item) => item.setAttribute('open', '')));
          await expectNoHorizontalScroll(page, `${path} (tudo aberto)`);
          await expectNoAxeViolations(page);
        }
      }
      expect(problems).toEqual([]);
    });

test('sends security headers and keeps signed-out visitors and forged cookies out', async ({
  page,
  request,
  baseURL,
}) => {
  const loginPage = await request.get('/login');
  expect(loginPage.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(loginPage.headers()['x-frame-options']).toBe('DENY');
  expect(loginPage.headers()['x-content-type-options']).toBe('nosniff');
  expect(loginPage.headers()['x-powered-by']).toBeUndefined();

  for (const path of ['/', '/inbox', '/profiles/resume', '/companies', '/settings']) {
    await page.goto(path);
    // The login remembers the page asked for; the home needs no reminder.
    const login = path === '/' ? '/login' : `/login?next=${encodeURIComponent(path)}`;
    await expect(page, path).toHaveURL(`${baseURL}${login}`);
  }
  await page
    .context()
    .addCookies([{ name: 'rolepilot-access-token', value: 'forged.jwt.value', url: baseURL! }]);
  for (const path of ['/', '/inbox', '/profiles/resume']) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/login/);
  }

  for (const path of ['/api/collection/scheduled', '/api/notifications/deliver']) {
    const denied = await request.post(path, { headers: { authorization: 'Bearer wrong' } });
    expect(denied.status(), path).toBe(401);
  }
  expect((await request.post('/api/telegram/webhook', { data: {} })).status()).toBe(401);
});

test('signing out ends the session, so a copied cookie no longer works, and spares other devices', async ({
  page,
  browser,
  baseURL,
  owner,
}) => {
  await signIn(page, owner);
  const copied = await page.context().cookies();
  const elsewhere = await browser.newContext({ baseURL });
  const otherDevice = await elsewhere.newPage();
  await signIn(otherDevice, owner);

  await page.goto('/inbox');
  await expect(page).toHaveURL(/\/inbox/);
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.context().addCookies(copied);
  await page.goto('/inbox');
  await expect(page).toHaveURL(/\/login/);
  await otherDevice.goto('/inbox');
  await expect(otherDevice).toHaveURL(/\/inbox/);
  await elsewhere.close();
});

test('a person who is not an admin cannot open the companies screen', async ({ page, owner }) => {
  await signIn(page, owner);
  await page.goto('/companies');
  await expect(page.getByRole('button', { name: /^Adicionar / })).toHaveCount(0);
  await expect(page.getByLabel('Nome da empresa')).toHaveCount(0);
});
