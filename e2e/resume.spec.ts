import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { test as base, expect, type Page } from '@playwright/test';
import { extractText, getDocumentProxy } from 'unpdf';

import { createAccount, deleteAccount, seedResume, signIn, type Account } from './support/accounts';
import { expectNoAxeViolations } from './support/axe';

const test = base.extend<{ owner: Account; other: Account }>({
  owner: async ({}, use) => {
    const account = await createAccount('resume-owner');
    await use(account);
    await deleteAccount(account);
  },
  other: async ({}, use) => {
    const account = await createAccount('resume-other');
    await use(account);
    await deleteAccount(account);
  },
});

const fixture = (name: string) => path.join(__dirname, 'fixtures', name);
const pasted = `# Resumo
Engenheira de software sênior com foco em acessibilidade e produtos de alta disponibilidade.
# Experiência
- Ação Digital: liderou migração para Next.js e reduziu o tempo de carregamento em 40%.
- Coração Labs: criou biblioteca de componentes com TypeScript.`;

const content = (page: Page) => page.getByLabel('Texto do currículo');
const confirm = (page: Page) =>
  page.getByLabel('Revisei o texto e confirmo que ele representa meu currículo.');
const save = (page: Page) => page.getByRole('button', { name: 'Salvar currículo' });
const importInput = (page: Page) => page.getByLabel('Selecionar PDF');

/** Script bodies the page downloaded, to prove the PDF libraries are loaded only on demand. */
function trackScripts(page: Page) {
  const bodies: Promise<string>[] = [];
  page.on('response', (response) => {
    if (response.request().resourceType() === 'script')
      bodies.push(response.text().catch(() => ''));
  });
  return async (pattern: RegExp) => (await Promise.all(bodies)).some((body) => pattern.test(body));
}
// String literals from inside each library: present only once its own chunk is downloaded.
const UNPDF = /FlateDecode/;
const REACT_PDF = /Helvetica-BoldOblique/;

/** Opens the screen and waits for hydration, so file and form handlers are attached. */
async function openResume(page: Page, query = '') {
  await page.goto(`/profiles/resume${query}`);
  await expect(page.getByRole('heading', { name: 'Currículo-base' })).toBeVisible();
  await page.waitForLoadState('networkidle');
}

test('pastes, confirms, saves, reloads and edits the base résumé, then exports it as PDF', async ({
  page,
  owner,
}) => {
  await signIn(page, owner);
  const loaded = trackScripts(page);
  await openResume(page);
  await expectNoAxeViolations(page);
  expect(await loaded(UNPDF), 'unpdf in the initial load').toBe(false);
  expect(await loaded(REACT_PDF), '@react-pdf in the initial load').toBe(false);
  await expect(page.getByRole('button', { name: 'Baixar PDF' })).toBeDisabled();

  // Client validation (react-hook-form + Zod): nothing is saved without explicit confirmation.
  await content(page).fill(pasted);
  await save(page).click();
  await expect(page.getByText('Confirme que revisou o texto antes de salvar.')).toBeVisible();
  await expectNoAxeViolations(page);

  await confirm(page).check();
  await save(page).click();
  await expect(page.getByRole('status').filter({ hasText: 'Currículo salvo.' })).toBeVisible();

  await page.reload();
  await expect(content(page)).toHaveValue(pasted);
  await expect(confirm(page)).not.toBeChecked();

  const edited = `${pasted}\n- Pão de Açúcar Tech: mentoria de 6 pessoas.`;
  await content(page).fill(edited);
  await confirm(page).check();
  await save(page).click();
  await expect(page.getByRole('status').filter({ hasText: 'Currículo salvo.' })).toBeVisible();
  await page.reload();
  await expect(content(page)).toHaveValue(edited);

  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar PDF' }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe(`curriculo-perfil-e2e-resume-owner.pdf`);
  const bytes = new Uint8Array(await readFile(await download.path()));
  expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
  const { text } = await extractText(await getDocumentProxy(bytes), { mergePages: true });
  expect(text).toContain('Pão de Açúcar Tech: mentoria de 6 pessoas.');
  expect(text).toContain('Coração Labs');
  expect(await loaded(REACT_PDF), '@react-pdf after export').toBe(true);
});

test('imports text from a selectable PDF into an editable preview and explains rejected files', async ({
  page,
  owner,
}) => {
  await signIn(page, owner);
  const loaded = trackScripts(page);
  await openResume(page);
  expect(await loaded(UNPDF), 'unpdf before the first import').toBe(false);

  await importInput(page).setInputFiles(fixture('resume-scanned.pdf'));
  await expect(
    page.getByRole('alert').filter({ hasText: /não tem texto selecionável/ }),
  ).toBeVisible();
  expect(await loaded(UNPDF), 'unpdf after the first import').toBe(true);

  await importInput(page).setInputFiles(fixture('not-a-pdf.pdf'));
  await expect(page.getByRole('alert').filter({ hasText: /não é um PDF./ })).toBeVisible();

  await importInput(page).setInputFiles(fixture('resume-protected.pdf'));
  await expect(page.getByRole('alert').filter({ hasText: 'protegido por senha' })).toBeVisible();

  await importInput(page).setInputFiles({
    name: 'grande.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(5 * 1024 * 1024)]),
  });
  await expect(page.getByRole('alert').filter({ hasText: /passa de 5 MB/ })).toBeVisible();
  await expect(content(page)).toHaveValue('');

  await importInput(page).setInputFiles(fixture('resume-text.pdf'));
  // Preview first: the editor is empty until the person accepts the text.
  await expect(page.getByText(/^resume-text\.pdf · \d+ KB · 2 páginas$/)).toBeVisible();
  await expect(page.getByLabel('Texto lido do PDF')).toContainText('# Experiência');
  await expect(content(page)).toHaveValue('');
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Usar este texto' }).click();
  await expect(content(page)).toBeFocused();
  await expect(content(page)).toHaveValue(/Experiência/);
  await expect(content(page)).toHaveValue(/São Paulo/);
  await expectNoAxeViolations(page);

  // The preview is editable and still requires confirmation.
  await content(page).press('End');
  await content(page).pressSequentially('\n- Correção manual após a importação.');
  await confirm(page).check();
  await save(page).click();
  await expect(page.getByRole('status').filter({ hasText: 'Currículo salvo.' })).toBeVisible();
  await page.reload();
  await expect(content(page)).toHaveValue(/Correção manual após a importação\.$/);
});

test('a failed, cancelled or accepted import never touches the saved résumé, and the swap can be undone', async ({
  page,
  owner,
}) => {
  await seedResume(owner, pasted);
  await signIn(page, owner);
  await openResume(page);
  const draft = `${pasted}\n- Rascunho ainda não salvo.`;
  await content(page).fill(draft);

  await importInput(page).setInputFiles(fixture('resume-protected.pdf'));
  await expect(page.getByRole('alert').filter({ hasText: 'protegido por senha' })).toBeVisible();
  await expect(content(page)).toHaveValue(draft);
  await page.getByRole('button', { name: 'Cancelar importação' }).click();

  await importInput(page).setInputFiles(fixture('resume-text.pdf'));
  await page.getByRole('button', { name: 'Usar este texto' }).click();
  await expect(content(page)).toHaveValue(draft);
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Substituir texto do editor' }).click();
  await expect(content(page)).toHaveValue(/Ação Digital \(2021–2026\)/);
  await page.getByRole('button', { name: /^Desfazer troca/ }).click();
  await expect(content(page)).toHaveValue(draft);

  await page.reload();
  await expect(content(page)).toHaveValue(pasted);
});

test('another account never sees or overwrites the résumé, even with the profile id in the URL', async ({
  browser,
  owner,
  other,
}) => {
  const ownerPage = await (await browser.newContext()).newPage();
  await signIn(ownerPage, owner);
  await openResume(ownerPage);
  await content(ownerPage).fill(pasted);
  await confirm(ownerPage).check();
  await save(ownerPage).click();
  await expect(ownerPage.getByRole('status').filter({ hasText: 'Currículo salvo.' })).toBeVisible();

  const otherPage = await (await browser.newContext()).newPage();
  await signIn(otherPage, other);
  await openResume(otherPage, `?profileId=${owner.profileId}`);
  await expect(
    otherPage.getByRole('alert').filter({ hasText: 'Perfil indisponível.' }),
  ).toBeVisible();
  await expect(content(otherPage)).toHaveCount(0);
  await expect(otherPage.getByText('Perfil E2E resume-owner')).toHaveCount(0);
  await expect(otherPage.getByText('Coração Labs')).toHaveCount(0);

  // Saving from the other account lands on its own profile only.
  await openResume(otherPage);
  await expect(
    otherPage.getByText('Nenhum currículo salvo para Perfil E2E resume-other.'),
  ).toBeVisible();
  await content(otherPage).fill('# Outro perfil\nTexto de outra conta com conteúdo suficiente.');
  await confirm(otherPage).check();
  await save(otherPage).click();
  await expect(otherPage.getByRole('status').filter({ hasText: 'Currículo salvo.' })).toBeVisible();

  await ownerPage.reload();
  await expect(content(ownerPage)).toHaveValue(pasted);
});
