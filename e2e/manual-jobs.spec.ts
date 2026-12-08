import { test as base, expect } from '@playwright/test';

import { createAccount, deleteAccount, signIn, type Account } from './support/accounts';
import { expectNoAxeViolations } from './support/axe';

const test = base.extend<{ owner: Account; other: Account }>({
  owner: async ({}, use) => {
    const account = await createAccount('owner');
    await use(account);
    await deleteAccount(account);
  },
  other: async ({}, use) => {
    const account = await createAccount('other');
    await use(account);
    await deleteAccount(account);
  },
});

const linkedinJobId = () => `41${Date.now().toString().slice(-8)}`;
const description =
  'Buscamos pessoa desenvolvedora Frontend sênior com React, TypeScript e Next.js para um produto web remoto no Brasil.';

async function addManualJob(
  page: import('@playwright/test').Page,
  job: { url: string; title: string; company: string },
) {
  await page.getByLabel(/^Link da vaga/).fill(job.url);
  await page.getByLabel(/^Cargo/).fill(job.title);
  await page.getByLabel(/^Empresa/).fill(job.company);
  await page.getByLabel(/^Localização/).fill('Brasil');
  await page.getByLabel(/^Descrição da vaga/).fill(description);
  await page.getByRole('button', { name: 'Salvar vaga' }).click();
}

test('captures a LinkedIn job, keeps it after reload, deduplicates the link and records a decision', async ({
  page,
  owner,
}) => {
  const id = linkedinJobId();
  await signIn(page, owner);
  await page.goto('/jobs/manual');
  await expect(page.getByRole('heading', { name: 'Adicionar vaga' })).toBeVisible();
  // Pre-existing on this screen (tracked in TESTING.md): the heading inherits the light-theme
  // text colour on FeitozaUI's always-dark Surface, and a FeitozaUI control renders #94A3B8 on
  // #4F525D. Anything else fails the test.
  await expectNoAxeViolations(page, [
    { rule: 'color-contrast', target: /<h2\b/, reason: 'heading text on dark Surface' },
    { rule: 'color-contrast', target: /^\.sc-/, reason: 'FeitozaUI control contrast' },
  ]);

  await addManualJob(page, {
    url: `https://www.linkedin.com/jobs/view/${id}/?trk=e2e`,
    title: 'Frontend Engineer Sênior',
    company: 'Acme E2E',
  });
  await expect(
    page.getByRole('status').filter({ hasText: 'Vaga adicionada ao perfil.' }),
  ).toBeVisible();

  await page.reload();
  const list = page.getByRole('list', { name: 'Vagas adicionadas manualmente' });
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list.getByRole('heading', { name: 'Frontend Engineer Sênior' })).toBeVisible();
  await expect(list.getByText('LinkedIn', { exact: true })).toBeVisible();

  // Same job through another LinkedIn URL shape: updates the row instead of duplicating it.
  await addManualJob(page, {
    url: `https://br.linkedin.com/jobs/view/frontend-engineer-at-acme-${id}?refId=x`,
    title: 'Frontend Engineer Sênior (React)',
    company: 'Acme E2E',
  });
  await expect(
    page.getByRole('status').filter({ hasText: 'Esta vaga já estava registrada neste perfil' }),
  ).toBeVisible();
  await page.reload();
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(
    list.getByRole('heading', { name: 'Frontend Engineer Sênior (React)' }),
  ).toBeVisible();

  await list.getByRole('link', { name: 'Abrir oportunidade' }).click();
  await expect(
    page.getByRole('heading', { name: 'Frontend Engineer Sênior (React)' }),
  ).toBeVisible();
  await expect(page.getByRole('main').getByText('Acme E2E', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Estado atual: Sem decisão')).toBeVisible();

  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByText('Estado atual: Salva')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Estado atual: Salva')).toBeVisible();
  await expect(page.getByRole('button', { name: '✓ Salva' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await page.getByRole('button', { name: 'Candidatada' }).click();
  await expect(page.getByText('Estado atual: Candidatada')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Estado atual: Candidatada')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Candidatada' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('another account cannot read a manual job captured by someone else', async ({
  browser,
  owner,
  other,
}) => {
  const ownerPage = await (await browser.newContext()).newPage();
  await signIn(ownerPage, owner);
  await ownerPage.goto('/jobs/manual');
  await addManualJob(ownerPage, {
    url: `https://br.indeed.com/viewjob?jk=${Date.now().toString(16).padStart(16, '0').slice(-16)}`,
    title: 'Vaga privada do Indeed',
    company: 'Privada E2E',
  });
  const opened = ownerPage.getByRole('status').getByRole('link', { name: 'Abrir oportunidade' });
  await expect(opened).toBeVisible();
  const jobPath = new URL((await opened.getAttribute('href'))!, 'http://x').pathname;
  await ownerPage.goto(jobPath);
  await expect(ownerPage.getByRole('heading', { name: 'Vaga privada do Indeed' })).toBeVisible();

  const otherPage = await (await browser.newContext()).newPage();
  await signIn(otherPage, other);

  await otherPage.goto(jobPath);
  await expect(otherPage.getByText('Vaga não encontrada')).toBeVisible();
  await expect(otherPage.getByText('Vaga privada do Indeed')).toHaveCount(0);
  await expect(otherPage.getByRole('button', { name: 'Salvar', exact: true })).toHaveCount(0);

  await otherPage.goto(`${jobPath}?profileId=${owner.profileId}`);
  await expect(otherPage.getByText('Perfil indisponível.')).toBeVisible();
  await expect(otherPage.getByText('Vaga privada do Indeed')).toHaveCount(0);

  await otherPage.goto('/jobs/manual');
  await expect(otherPage.getByText('Nenhuma vaga adicionada')).toBeVisible();
  await expect(otherPage.getByRole('list', { name: 'Vagas adicionadas manualmente' })).toHaveCount(
    0,
  );

  for (const path of ['/inbox', '/jobs/evaluate']) {
    const response = await otherPage.goto(path);
    expect(response?.status()).toBe(200);
    await expect(otherPage.getByRole('main')).toBeVisible();
    await expect(otherPage.getByRole('main').getByRole('alert')).toHaveCount(0);
    await expect(otherPage.getByText('Vaga privada do Indeed')).toHaveCount(0);
  }

  await ownerPage.context().close();
  await otherPage.context().close();
});
