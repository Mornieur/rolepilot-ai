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
  await expectNoAxeViolations(page);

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

  await list.getByRole('link', { name: 'Ver vaga' }).click();
  await expect(
    page.getByRole('heading', { name: 'Frontend Engineer Sênior (React)' }),
  ).toBeVisible();
  await expect(page.getByRole('main').getByText('Acme E2E', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Estado atual: Sem decisão')).toBeVisible();

  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByText('Estado atual: Salva')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Estado atual: Salva')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remover dos salvos' })).toBeEnabled();

  await page
    .getByRole('group', { name: 'Sua decisão' })
    .getByRole('button', { name: 'Já me candidatei' })
    .click();
  await expect(page.getByText('Estado atual: Candidatada')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Estado atual: Candidatada')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Desfazer marcação de candidatura' }),
  ).toBeEnabled();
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
  const opened = ownerPage.getByRole('status').getByRole('link', { name: 'Ver vaga' });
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

test('keeps a LinkedIn post as a reference and merges it with the official ad', async ({
  page,
  owner,
}) => {
  const postId = `71${Date.now()}0000`;
  const post = `https://www.linkedin.com/posts/acme-activity-${postId}-AbCd`;
  await signIn(page, owner);
  await page.goto('/jobs/manual');
  const search = page.getByRole('link', { name: /^Publicações sobre Frontend Engineer/ });
  await expect(search).toHaveAttribute('href', /^https:\/\/www\.linkedin\.com\/search\/results\//);
  await expect(search).toHaveAttribute('rel', /noopener/);

  await page.getByLabel(/^Link da publicação/).fill(post);
  await addManualJob(page, { url: '', title: 'Frontend do post', company: 'Acme Post' });
  await expect(
    page.getByRole('status').filter({ hasText: 'Disponibilidade a confirmar' }),
  ).toBeVisible();
  await page.reload();
  const list = page.getByRole('list', { name: 'Vagas adicionadas manualmente' });
  await expect(list.getByText('Disponibilidade a confirmar')).toBeVisible();
  await list.getByRole('link', { name: 'Ver vaga' }).click();
  // The absence check below also passes on the page being left, so wait for the job page first.
  await expect(page).toHaveURL(/\/opportunities\//);
  await expect(page.getByRole('heading', { level: 1, name: 'Frontend do post' })).toBeVisible();
  await expect(page.getByText('Vaga aberta na fonte')).toHaveCount(0);
  await expectNoAxeViolations(page);

  await page.goto('/jobs/manual');
  await page.getByLabel(/^Link da publicação/).fill(post);
  await addManualJob(page, {
    url: `https://vagas.example.test/${postId}`,
    title: 'Frontend oficial',
    company: 'Acme Post',
  });
  await expect(
    page.getByRole('status').filter({ hasText: 'já estava registrada neste perfil' }),
  ).toBeVisible();
  await page.reload();
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list.getByText('Disponibilidade a confirmar')).toHaveCount(0);
  await expect(list.getByRole('link', { name: /^Publicação de referência/ })).toBeVisible();
});
