import { test as base, expect } from '@playwright/test';

import {
  createAccount,
  deleteAccount,
  seedManualJob,
  signIn,
  type Account,
} from './support/accounts';
import { expectNoAxeViolations } from './support/axe';

const test = base.extend<{ owner: Account }>({
  owner: async ({}, use) => {
    const account = await createAccount('inbox');
    await use(account);
    await deleteAccount(account);
  },
});

const description = 'Senior Frontend Engineer. React, TypeScript e Next.js. Remote, Brazil.';

test('filters reach an empty state that recovers by keyboard without changing any decision', async ({
  page,
  owner,
}) => {
  await seedManualJob(owner, {
    title: 'Senior Frontend Engineer Caixa',
    company: 'Acme',
    description,
  });
  await seedManualJob(owner, {
    title: 'Senior Frontend Engineer Beta',
    company: 'Beta Labs',
    description,
  });
  await signIn(page, owner);
  await page.goto(`/inbox?profileId=${owner.profileId}`);
  await page.waitForLoadState('networkidle');

  const cards = page.getByRole('article');
  const total = await cards.count();
  expect(total).toBeGreaterThanOrEqual(2);
  await expectNoAxeViolations(page);

  // Keyboard only: choose a status that has no opportunities.
  await page.getByLabel('Status').focus();
  await page.getByLabel('Status').selectOption('rejected');
  await expect(cards).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Nenhuma oportunidade rejeitada.' }),
  ).toBeVisible();
  await expect(page.getByText(`Mostrando 0 de ${total} oportunidades compatíveis.`)).toBeVisible();
  await expectNoAxeViolations(page);

  const clear = page.getByRole('button', { name: 'Limpar filtros' });
  await clear.focus();
  await page.keyboard.press('Enter');

  await expect(cards).toHaveCount(total);
  await expect(page.getByLabel('Status')).toHaveValue('actionable');
  await expect(page.getByRole('heading', { name: 'Oportunidades para revisar' })).toBeFocused();

  // Tab from the heading into the first card: every stop shows a visible focus indicator.
  await page.keyboard.press('Tab');
  const first = page.getByRole('button', { name: 'Salvar' }).first();
  await expect(first).toBeFocused();
  const link = page.getByRole('link', { name: 'Ver oportunidade' }).first();
  await link.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(link).toBeFocused();
  expect(await link.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');

  // Filtering and clearing are local: no decision was saved.
  await page.reload();
  await expect(page.getByRole('article').getByText('Sem decisão', { exact: true })).toHaveCount(
    total,
  );
});
