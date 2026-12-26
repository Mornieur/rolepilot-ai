import { test as base, expect } from '@playwright/test';

import {
  createAccount,
  deleteAccount,
  seedManualJob,
  signIn,
  type Account,
} from './support/accounts';

const test = base.extend<{ owner: Account }>({
  owner: async ({}, use) => {
    const account = await createAccount('session-return');
    await use(account);
    await deleteAccount(account);
  },
});
test.use({ viewport: { width: 360, height: 740 } });

const jobFor = (owner: Account, company = 'Acme') =>
  seedManualJob(owner, {
    title: `Senior Frontend Engineer ${company}`,
    company,
    description: 'Vaga remota no Brasil para React e TypeScript, senior frontend engineer.',
  });

/** Same signature, so Supabase refuses it: only the refresh token can open the session again. */
function expired(token: string) {
  const [header, payload, signature] = token.split('.');
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
  claims.exp = Math.floor(Date.now() / 1000) - 60;
  return [header, Buffer.from(JSON.stringify(claims)).toString('base64url'), signature].join('.');
}

test('a job link opens with an expired session, and after the login when it has ended', async ({
  page,
  owner,
}) => {
  const jobId = await jobFor(owner);
  const link = `/opportunities/${jobId}?profileId=${owner.profileId}`;
  await signIn(page, owner);
  const cookies = await page.context().cookies();
  const access = cookies.find((cookie) => cookie.name === 'rolepilot-access-token')!;
  await page.context().addCookies([{ ...access, value: expired(access.value) }]);

  await page.goto(link);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Senior Frontend Engineer');
  const renewed = (await page.context().cookies()).find((cookie) => cookie.name === access.name)!;
  expect(renewed.httpOnly).toBe(true);
  expect(renewed.value).not.toBe(expired(access.value));

  await page.context().clearCookies();
  await page.goto(link);
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByRole('textbox', { name: /E-mail/ }).fill(owner.email);
  await page.getByLabel(/^Senha/).fill('senha-errada');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByText('Não foi possível entrar com estas credenciais.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: /E-mail/ })).toHaveValue(owner.email);
  await page.getByLabel(/^Senha/).fill(owner.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(new RegExp(`/opportunities/${jobId}`));
});

test('the Caixa keeps its filters and shows a decision made on the opportunity page', async ({
  page,
  owner,
}) => {
  await jobFor(owner, 'Alfa');
  await jobFor(owner, 'Beta');
  await signIn(page, owner);
  await page.goto(`/inbox?profileId=${owner.profileId}`);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Filtros' }).click();
  await page.getByLabel('Empresa').selectOption('Beta');
  await expect(page.getByRole('article')).toHaveCount(1);

  await page.getByRole('link', { name: 'Senior Frontend Engineer Beta' }).click();
  await page.getByRole('link', { name: 'Voltar para a Caixa' }).first().click();
  await expect(page.getByLabel('Empresa')).toHaveValue('Beta');
  await expect(page.getByRole('article')).toHaveCount(1);

  await page.getByRole('link', { name: 'Ver vaga' }).click();
  await page.waitForURL(/\/opportunities\//);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Ignorar' }).click();
  await expect(page.getByText('Decisão salva.')).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel('Empresa')).toHaveValue(/Beta|all/);
  await expect(page.getByRole('article').filter({ hasText: 'Beta' })).toHaveCount(0);
});
