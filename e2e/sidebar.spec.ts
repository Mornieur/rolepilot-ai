import { test as base, expect, type Page } from '@playwright/test';

import { createAccount, deleteAccount, signIn, type Account } from './support/accounts';
import { expectNoAxeViolations } from './support/axe';

const test = base.extend<{ owner: Account }>({
  owner: async ({}, use) => {
    const account = await createAccount('sidebar');
    await use(account);
    await deleteAccount(account);
  },
});

const desktop = { width: 1280, height: 800 };
const phone = { width: 390, height: 844 };
const mainNav = (page: Page) => page.getByRole('navigation', { name: 'Navegação principal' });
const contentWidth = (page: Page) =>
  page.locator('#conteudo').evaluate((element) => element.getBoundingClientRect().width);

test('collapses the desktop sidebar, keeps the choice and survives resizing', async ({
  page,
  owner,
}) => {
  await page.setViewportSize(desktop);
  await signIn(page, owner);
  await page.goto('/settings');
  await expect(mainNav(page)).toBeVisible();
  const expandedWidth = await contentWidth(page);

  await page.getByRole('button', { name: 'Recolher menu' }).click();
  await expect(mainNav(page)).toBeHidden();
  const expand = page.getByRole('button', { name: 'Expandir menu' });
  await expect(expand).toBeVisible();
  await expect(expand).toBeFocused();
  // The content takes the space the sidebar left.
  expect(await contentWidth(page)).toBeGreaterThan(expandedWidth + 200);
  await expectNoAxeViolations(page);

  // The choice survives a reload (rendered by the server from the cookie) and navigation.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Expandir menu' })).toBeVisible();
  await expect(mainNav(page)).toBeHidden();
  await page.goto('/applications');
  await expect(page.getByRole('button', { name: 'Expandir menu' })).toBeVisible();

  // Narrowing the window with the sidebar collapsed: the phone drawer still works, with Esc
  // closing it and focus going back to the Menu button.
  await page.setViewportSize(phone);
  await expect(page.getByRole('button', { name: 'Expandir menu' })).toBeHidden();
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  await menu.click();
  const drawer = page.getByRole('dialog', { name: 'Menu' });
  await expect(drawer.getByRole('link', { name: 'Configurações' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(menu).toBeFocused();

  // Widening again restores the collapsed desktop layout, and expanding brings the menu back.
  await page.setViewportSize(desktop);
  await expect(menu).toBeHidden();
  await page.getByRole('button', { name: 'Expandir menu' }).click();
  await expect(mainNav(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Recolher menu' })).toBeFocused();
  await page.reload();
  await expect(mainNav(page)).toBeVisible();
});
