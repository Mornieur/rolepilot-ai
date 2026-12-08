import { randomInt } from 'node:crypto';
import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test';

import { createAccount, deleteAccount, signIn, type Account } from './support/accounts';
import { expectNoAxeViolations } from './support/axe';
import { e2eSecrets } from './support/e2e-env';

const test = base.extend<{ owner: Account; other: Account }>({
  owner: async ({}, use) => {
    const account = await createAccount('tg-owner');
    await use(account);
    await deleteAccount(account);
  },
  other: async ({}, use) => {
    const account = await createAccount('tg-other');
    await use(account);
    await deleteAccount(account);
  },
});

const SCOPE = 'section[aria-labelledby="telegram-heading"]';
const randomId = () => randomInt(1_000_000, 2_000_000_000);

async function generateCode(page: Page) {
  await page.getByRole('button', { name: 'Vincular Telegram' }).click();
  const open = page.getByRole('link', { name: /Abrir Telegram/ });
  await expect(open).toBeVisible();
  const href = (await open.getAttribute('href')) ?? '';
  expect(href).toContain(e2eSecrets.botUsername);
  const code = new URL(href).searchParams.get('start');
  expect(code).toMatch(/^[A-Za-z0-9_-]{43}$/);
  return code as string;
}

function send(
  request: APIRequestContext,
  text: string,
  chat: { id: number; type: string },
  secret: string = e2eSecrets.webhook,
) {
  return request.post('/api/telegram/webhook', {
    headers: { 'X-Telegram-Bot-Api-Secret-Token': secret },
    data: {
      update_id: randomId(),
      message: {
        message_id: 1,
        date: Math.floor(Date.now() / 1000),
        text,
        chat,
        from: { id: chat.id, is_bot: false, first_name: 'E2E' },
      },
    },
  });
}

test('links a private chat from the settings page, rejects reuse and unlinks', async ({
  page,
  browser,
  request,
  owner,
  other,
}) => {
  await signIn(page, owner);
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Configurações', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Telegram', level: 2 })).toBeVisible();
  await expect(page.getByText('Não vinculado', { exact: true })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expectNoAxeViolations(page, [], SCOPE);

  const code = await generateCode(page);
  const chat = { id: randomId(), type: 'private' };

  const ok = await send(request, `/start ${code}`, chat);
  expect(ok.status()).toBe(200);
  const body = await ok.json();
  expect(body.method).toBe('sendMessage');
  expect(body.text).toContain('Pronto!');

  await page.getByRole('button', { name: 'Já iniciei, atualizar' }).click();
  await expect(page.getByText(/Vinculado desde/)).toBeVisible();
  await expectNoAxeViolations(page, [], SCOPE);

  const reused = await send(request, `/start ${code}`, chat);
  expect(reused.status()).toBe(200);
  expect((await reused.json()).text).toContain('Link inválido ou já usado');

  const wrong = await send(request, '/start x', chat, 'segredo-errado');
  expect(wrong.status()).toBe(401);

  const group = await send(request, `/start ${code}`, { id: -randomId(), type: 'group' });
  expect(group.status()).toBe(200);
  expect((await group.json()).text).toContain('Só funciono em conversa privada');

  const otherPage = await (await browser.newContext()).newPage();
  await signIn(otherPage, other);
  await otherPage.goto('/settings');
  const otherCode = await generateCode(otherPage);
  const taken = await send(request, `/start ${otherCode}`, chat);
  expect(taken.status()).toBe(200);
  expect((await taken.json()).text).toContain('já está ligado a outra conta');

  await page.getByRole('button', { name: 'Desvincular' }).click();
  await expect(page.getByText('Parar de receber vagas no Telegram?')).toBeVisible();
  await page.getByRole('button', { name: 'Sim, desvincular' }).click();
  await expect(page.getByText('Não vinculado', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Vincular Telegram' })).toBeVisible();
});
