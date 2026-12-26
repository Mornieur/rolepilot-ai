import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { test as base, expect, type Locator, type Page } from '@playwright/test';

import { createAccount, deleteAccount, signIn, type Account } from './support/accounts';
import { expectNoAxeViolations } from './support/axe';
import { readLocalSupabase } from './support/local-supabase';

/**
 * Post-Phase 3 hotfix (2026-12-13), against the local Supabase stack with a real session:
 * - menu navigation to Caixa and Vagas under controlled latency and a failed RSC request;
 * - Início without the duplicated header shortcuts;
 * - every decision reverted by its active control, persisted across a reload, with a failed
 *   undo leaving the decision as it was, and "Desfazer marcação de candidatura" keeping the
 *   tracked application;
 * - the Gemini analysis badge and panel agreeing right after the analysis and after a reload.
 */
function admin() {
  const { apiUrl, serviceRoleKey } = readLocalSupabase();
  return createClient(apiUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
function must<T>(result: { data: T; error: unknown }) {
  if (result.error) throw result.error;
  return result.data;
}

type Seed = { token: string; jobIds: string[] };

const JOBS = 3;
const shots = process.env.E2E_SHOTS_DIR;

const test = base.extend<{ owner: Account; seed: Seed }>({
  owner: async ({}, use) => {
    const account = await createAccount('nav-decisions');
    await use(account);
    await deleteAccount(account);
  },
  seed: async ({}, use) => {
    const client = admin();
    const token = `N${randomUUID().slice(0, 6)}`;
    const board = `e2e-nav-${token}`;
    const company = must(
      await client
        .from('target_companies')
        .insert({ name: `Navegação ${token}`, provider: 'greenhouse', board_identifier: board })
        .select('id')
        .single(),
    ) as { id: string };
    const rows = Array.from({ length: JOBS }, (_, index) => ({
      provider: 'greenhouse',
      target_company_id: company.id,
      external_id: `${board}-${index}`,
      title: `Senior Frontend Engineer ${token} ${index}`,
      location: 'Brazil (Remote)',
      description_text: `Senior role. React, TypeScript and Next.js. Remote in Brazil. ${token}.`,
      original_url: `https://jobs.example.test/${board}/${index}`,
    }));
    const inserted = must(
      await client.from('jobs').insert(rows).select('id,external_id'),
    ) as Array<{
      id: string;
      external_id: string;
    }>;
    const jobIds = rows.map(
      (row) => inserted.find((job) => job.external_id === row.external_id)!.id,
    );
    await use({ token, jobIds });
    must(await client.from('target_companies').delete().eq('id', company.id));
  },
});

const mainNav = (page: Page) => page.getByRole('navigation', { name: 'Navegação principal' });
const cardOf = (page: Page, title: string) =>
  page.getByRole('article').filter({ has: page.getByRole('heading', { name: title }) });
const decisionState = (card: Locator) => card.getByText(/^Estado atual:/);
const isServerAction = (method: string, headers: Record<string, string>) =>
  method === 'POST' && 'next-action' in headers;

async function shot(page: Page, name: string) {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: false });
}

test('menu navigation to Caixa and Vagas commits, recovers from a failed request and shows progress', async ({
  page,
  owner,
  seed,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signIn(page, owner);
  await page.goto('/');
  // Survives client-side navigation, lost on a document reload.
  await page.evaluate(() => ((window as unknown as { marker: number }).marker = 1));

  // Slow network: the RSC payload of /inbox takes 2.5 s. The clicked menu link shows it is
  // working at once instead of looking dead.
  await page.route(
    (url) => url.pathname === '/inbox' && url.searchParams.has('_rsc'),
    async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      await route.continue();
    },
  );
  const caixa = mainNav(page).getByRole('link', { name: 'Caixa' });
  await caixa.click();
  await expect(caixa.locator('[data-pending]')).toBeVisible({ timeout: 1000 });
  await shot(page, 'nav-pending-desktop');
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(
    page.getByRole('heading', { name: 'Caixa de oportunidades', level: 1 }),
  ).toBeVisible();
  await expect(caixa).toHaveAttribute('aria-current', 'page');
  await expect(
    page.getByRole('heading', { name: `Senior Frontend Engineer ${seed.token} 0` }),
  ).toBeVisible();
  await expect(caixa.locator('[data-pending]')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { marker?: number }).marker)).toBe(1);
  await page.unroute((url) => url.pathname === '/inbox' && url.searchParams.has('_rsc'));

  // The RSC request fails (HTTP 500): Next falls back to a full navigation and the page renders.
  let failed = 0;
  await page.route(
    (url) => url.pathname === '/jobs' && url.searchParams.has('_rsc'),
    async (route) => {
      failed += 1;
      await route.fulfill({ status: 500, body: 'falha simulada' });
    },
  );
  await mainNav(page).getByRole('link', { name: 'Vagas', exact: true }).click();
  await expect(page).toHaveURL(/\/jobs$/);
  await expect(page.getByRole('heading', { name: 'Vagas coletadas', level: 1 })).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Páginas de vagas', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: `Senior Frontend Engineer ${seed.token} 0` }),
  ).toBeVisible();
  expect(failed).toBeGreaterThan(0);
  await expectNoAxeViolations(page);
});

test('the phone menu reaches Caixa and Vagas', async ({ page, owner, seed }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, owner);
  for (const [label, path, heading] of [
    ['Caixa', /\/inbox$/, 'Caixa de oportunidades'],
    ['Vagas', /\/jobs$/, 'Vagas coletadas'],
  ] as const) {
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page
      .getByRole('dialog', { name: 'Menu' })
      .getByRole('link', { name: label, exact: true })
      .click();
    await expect(page).toHaveURL(path);
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: `Senior Frontend Engineer ${seed.token} 0` }),
    ).toBeVisible();
    // No horizontal scrolling on the phone.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
  }
  await shot(page, 'inbox-phone');
});

test('Início has no duplicated shortcuts in its header and keeps the section actions', async ({
  page,
  owner,
}) => {
  await signIn(page, owner);
  await page.goto(`/?profileId=${owner.profileId}`);
  const header = page.locator('#conteudo header').first();
  await expect(header.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(header.getByRole('link')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Abrir Caixa' })).toHaveAttribute(
    'href',
    `/inbox?profileId=${owner.profileId}`,
  );
  await expect(page.getByRole('link', { name: 'Avaliar vagas' }).last()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Gerenciar empresas' })).toBeVisible();
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme });
    await page.reload();
    await expectNoAxeViolations(page);
    await shot(page, `inicio-${theme}`);
  }
});

test('on a phone, the minimum score narrows the Caixa and can be cleared', async ({
  page,
  owner,
  seed,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await signIn(page, owner);
  await page.goto(`/inbox?profileId=${owner.profileId}`);
  const cards = page.getByRole('article');
  await expect(cardOf(page, `Senior Frontend Engineer ${seed.token} 0`)).toBeVisible();
  const scores = async () =>
    (await cards.getByText(/^\d+\/100$/).allTextContents()).map((text) => parseInt(text, 10));
  const all = await scores();
  for (const minimum of [70, 80, 90]) {
    if (minimum === 70) await page.getByRole('button', { name: /^Filtros/ }).click();
    await page.getByLabel('Nota mínima').selectOption(`${minimum} ou mais`);
    await expect(cards).toHaveCount(all.filter((score) => score >= minimum).length);
    expect((await scores()).every((score) => score >= minimum)).toBe(true);
  }
  await expectNoAxeViolations(page);
  await page.getByLabel('Nota mínima').selectOption('Todas');
  await expect(cards).toHaveCount(all.length);
});

test('decisions in the Caixa are reverted by their active control and survive a reload', async ({
  page,
  owner,
  seed,
}) => {
  await signIn(page, owner);
  await page.goto(`/inbox?profileId=${owner.profileId}`);
  const summary = page.getByLabel('Resumo diário');
  const title = `Senior Frontend Engineer ${seed.token} 0`;
  const card = cardOf(page, title);
  await expect(summary).toContainText('0salvas entre as compatíveis');

  await card.getByRole('button', { name: 'Salvar' }).click();
  await expect(card.getByRole('button', { name: 'Remover dos salvos' })).toBeEnabled();
  await expect(summary).toContainText('1salvas entre as compatíveis');
  await page.reload();
  await expect(decisionState(card)).toHaveText('Estado atual: Salva');
  await expect(summary).toContainText('1salvas entre as compatíveis');

  await card.getByRole('button', { name: 'Remover dos salvos' }).click();
  await expect(decisionState(card)).toHaveText('Estado atual: Sem decisão');
  await expect(summary).toContainText('0salvas entre as compatíveis');
  await page.reload();
  await expect(decisionState(card)).toHaveText('Estado atual: Sem decisão');

  // Ignoring takes the job out of the default filter, but the card stays to be undone.
  await card.getByRole('button', { name: 'Mais ações' }).click();
  await card.getByRole('button', { name: 'Ignorar' }).click();
  await expect(card.getByRole('button', { name: 'Desfazer ignorar' })).toBeEnabled();
  await card.getByRole('button', { name: 'Desfazer ignorar' }).click();
  await expect(decisionState(card)).toHaveText('Estado atual: Sem decisão');

  await card.getByRole('button', { name: 'Não tenho interesse' }).click();
  const undoReject = card.getByRole('button', { name: 'Desfazer “Não tenho interesse”' });
  await expect(undoReject).toBeEnabled();
  await page.reload();
  // After a reload the decided job is out of the default list: it is under its own filter.
  await page.getByLabel('Status').selectOption('rejected');
  await expect(decisionState(card)).toHaveText('Estado atual: Não tenho interesse');

  // The undo request fails: the decision stays and the person is told.
  await page.route('**/inbox**', async (route) => {
    const request = route.request();
    if (isServerAction(request.method(), request.headers())) await route.abort('failed');
    else await route.continue();
  });
  await undoReject.click();
  await expect(card.getByRole('alert')).toContainText('Não foi possível desfazer a decisão');
  await expect(decisionState(card)).toHaveText('Estado atual: Não tenho interesse');
  await expect(undoReject).toBeEnabled();
  await page.unroute('**/inbox**');
  await page.reload();
  await page.getByLabel('Status').selectOption('rejected');
  await expect(decisionState(card)).toHaveText('Estado atual: Não tenho interesse');

  await undoReject.click();
  await expect(decisionState(card)).toHaveText('Estado atual: Sem decisão');
  const stored = must(
    await admin()
      .from('job_user_statuses')
      .select('status')
      .eq('profile_id', owner.profileId)
      .eq('job_id', seed.jobIds[0])
      .single(),
  ) as { status: string };
  expect(stored.status).toBe('new');
  await expectNoAxeViolations(page);
});

test('undoing an application keeps its tracking and says so before confirming', async ({
  page,
  owner,
  seed,
}) => {
  await signIn(page, owner);
  const jobId = seed.jobIds[1];
  const opportunity = `/opportunities/${jobId}?profileId=${owner.profileId}`;
  await page.goto(opportunity);
  const controls = page.getByRole('group', { name: 'Sua decisão' });
  await controls.getByRole('button', { name: 'Já me candidatei' }).click();
  await expect(
    controls.getByRole('button', { name: 'Desfazer marcação de candidatura' }),
  ).toBeEnabled();
  // The tracked application moves on in Candidaturas.
  must(
    await admin()
      .from('job_applications')
      .update({ stage: 'interview' })
      .eq('profile_id', owner.profileId)
      .eq('job_id', jobId),
  );

  await controls.getByRole('button', { name: 'Desfazer marcação de candidatura' }).click();
  const question = page.getByRole('heading', { name: 'Desfazer a marcação de candidatura?' });
  await expect(question).toBeFocused();
  await expect(page.getByText(/continua salvo, na etapa “Entrevista”/)).toBeVisible();
  await shot(page, 'undo-applied-confirm');
  await page.getByRole('button', { name: 'Desfazer marcação', exact: true }).click();
  await expect(page.getByText(/^Estado atual:/)).toHaveText('Estado atual: Sem decisão');
  await page.reload();
  await expect(page.getByText(/^Estado atual:/)).toHaveText('Estado atual: Sem decisão');

  await page.goto(`/applications?profileId=${owner.profileId}`);
  const tracked = cardOf(page, `Senior Frontend Engineer ${seed.token} 1`);
  await expect(tracked.getByText('Marcação desfeita')).toBeVisible();
  await expect(tracked.getByLabel('Etapa')).toHaveValue('interview');
  await expectNoAxeViolations(page);
});

test('the Gemini badge and panel agree after analysing and after a reload', async ({
  page,
  owner,
  seed,
}) => {
  await signIn(page, owner);
  await page.goto(`/jobs/evaluate?profileId=${owner.profileId}`);
  const card = cardOf(page, `Senior Frontend Engineer ${seed.token} 2`);
  const badges = card.getByLabel('Estado da oportunidade');
  await expect(badges).toContainText('Análise por IA: ainda não analisada');
  await card.getByText('Ver análise com Gemini').click();
  await card.getByRole('button', { name: 'Analisar com Gemini' }).click();
  await expect(card.getByText('Análise salva: atual.')).toBeVisible();
  await expect(badges).toContainText('Análise por IA: atual');
  await expect(badges).not.toContainText('ainda não analisada');
  await shot(page, 'analysis-after');

  await page.reload();
  await expect(badges).toContainText('Análise por IA: atual');
  await card.getByText('Ver análise com Gemini').click();
  await expect(card.getByText('Análise salva: atual.')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Reanalisar com Gemini' })).toBeEnabled();
});

test('decision buttons keep a visible focus, a pressed look and still spinners under reduced motion', async ({
  page,
  owner,
  seed,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signIn(page, owner);
  await page.goto(`/inbox?profileId=${owner.profileId}`);
  const card = cardOf(page, `Senior Frontend Engineer ${seed.token} 0`);
  const save = card.getByRole('button', { name: 'Salvar' });
  await save.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(save).toBeFocused();
  const outline = await save.evaluate((element) => getComputedStyle(element).outlineStyle);
  const shadow = await save.evaluate((element) => getComputedStyle(element).boxShadow);
  expect(outline !== 'none' || shadow !== 'none').toBe(true);

  // Keyboard activation; the spinner shown while pending does not spin.
  await page.route('**/inbox**', async (route) => {
    if (isServerAction(route.request().method(), route.request().headers()))
      await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.keyboard.press('Enter');
  const busy = card.getByRole('button', { name: 'Salvando…' });
  await expect(busy).toBeDisabled();
  const spinning = await busy
    .locator('[aria-hidden="true"]')
    .first()
    .evaluate((element) => {
      const animated = [element, ...element.querySelectorAll('*')].map(
        (node) => getComputedStyle(node).animationDuration,
      );
      return animated.some((duration) => duration !== '0s' && parseFloat(duration) > 0.01);
    });
  expect(spinning).toBe(false);
  const undo = card.getByRole('button', { name: 'Remover dos salvos' });
  await expect(undo).toBeEnabled();
  // The spinner disabled the button; the keyboard goes on from the same place.
  await expect(undo).toBeFocused();
});
