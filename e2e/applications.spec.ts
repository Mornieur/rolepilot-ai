import { test as base, expect, type Page } from '@playwright/test';

import {
  createAccount,
  deleteAccount,
  seedManualJob,
  signIn,
  type Account,
} from './support/accounts';
import { expectNoAxeViolations } from './support/axe';

const test = base.extend<{ owner: Account; other: Account }>({
  owner: async ({}, use) => {
    const account = await createAccount('app-owner');
    await use(account);
    await deleteAccount(account);
  },
  other: async ({}, use) => {
    const account = await createAccount('app-other');
    await use(account);
    await deleteAccount(account);
  },
});

// The app shell and the profile selector predate E4; the scan covers the applications list only.
const LIST_SCOPE = 'section[aria-labelledby="applications-heading"]';

const card = (page: Page, title: string) => page.getByRole('article', { name: title });

test('tracks an application from the decision to stage change, notes, reload and undo', async ({
  page,
  owner,
}) => {
  const title = 'Engenheira Frontend E4';
  const jobId = await seedManualJob(owner, {
    title,
    company: 'Acme',
    description: 'React e Next.js.',
  });
  await signIn(page, owner);
  await page.goto(`/opportunities/${jobId}?profileId=${owner.profileId}`);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Candidatada', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Candidatada', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('link', { name: 'Ver em Candidaturas' }).click();
  await expect(page).toHaveURL(/\/applications\?profileId=/);

  const item = card(page, title);
  await expect(page.getByRole('heading', { name: 'Candidaturas', level: 1 })).toBeVisible();
  await expect(item).toBeVisible();
  await expect(item.getByText('Candidatada', { exact: true }).first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expectNoAxeViolations(page, [], LIST_SCOPE);

  await item.getByLabel('Etapa').selectOption('interview');
  await item.getByRole('button', { name: 'Salvar etapa' }).click();
  await expect(item.getByText('Etapa atualizada.')).toBeVisible();

  await item.getByLabel('Notas').fill('Entrevista com a Ana na terça.');
  await item.getByRole('button', { name: 'Salvar notas' }).click();
  await expect(item.getByText('Notas salvas.')).toBeVisible();

  await page.reload();
  const reloaded = card(page, title);
  await expect(reloaded.getByLabel('Etapa')).toHaveValue('interview');
  await expect(reloaded.getByLabel('Notas')).toHaveValue('Entrevista com a Ana na terça.');
  await reloaded.getByText(/^Histórico \(/).click();
  await expect(reloaded.getByText(/De Candidatada para Entrevista/)).toBeVisible();

  await reloaded.getByRole('button', { name: 'Desfazer última mudança' }).click();
  await expect(reloaded.getByLabel('Etapa')).toHaveValue('applied');
  await expect(reloaded.getByText(/Correção: voltou de Entrevista para Candidatada/)).toBeVisible();
  await expect(reloaded.getByRole('button', { name: 'Desfazer última mudança' })).toBeDisabled();

  await page.goto(`/applications?profileId=${owner.profileId}&stage=offer`);
  await expect(page.getByText('Nenhuma candidatura nesta etapa.')).toBeVisible();
  await page.getByRole('link', { name: 'Limpar filtro' }).click();
  await expect(card(page, title)).toBeVisible();
});

test('another account does not see the application nor open it with the other profile id', async ({
  browser,
  owner,
  other,
}) => {
  const title = 'Vaga privada E4';
  const jobId = await seedManualJob(owner, { title, company: 'Acme', description: 'React.' });
  const ownerPage = await (await browser.newContext()).newPage();
  await signIn(ownerPage, owner);
  await ownerPage.goto(`/opportunities/${jobId}?profileId=${owner.profileId}`);
  await ownerPage.waitForLoadState('networkidle');
  await ownerPage.getByRole('button', { name: 'Candidatada', exact: true }).click();
  await expect(ownerPage.getByRole('link', { name: 'Ver em Candidaturas' })).toBeVisible();

  const otherPage = await (await browser.newContext()).newPage();
  await signIn(otherPage, other);
  await otherPage.goto(`/applications?profileId=${other.profileId}`);
  await expect(otherPage.getByText(/Você ainda não registrou candidaturas/)).toBeVisible();
  await expect(otherPage.getByText(title)).toHaveCount(0);
  await otherPage.goto(`/applications?profileId=${owner.profileId}`);
  await expect(otherPage.getByText('Perfil indisponível.')).toBeVisible();
  await expect(otherPage.getByText(title)).toHaveCount(0);
});
