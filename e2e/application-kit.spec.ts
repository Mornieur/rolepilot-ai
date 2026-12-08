import { readFile } from 'node:fs/promises';

import { test as base, expect, type Page } from '@playwright/test';
import { extractText, getDocumentProxy } from 'unpdf';

import {
  createAccount,
  deleteAccount,
  renameJob,
  seedManualJob,
  seedResume,
  signIn,
  type Account,
} from './support/accounts';
import { expectNoAxeViolations } from './support/axe';

const fakeGemini = `http://127.0.0.1:${Number(process.env.FAKE_GEMINI_PORT ?? 3199)}`;
const geminiCalls = async () => Number(await (await fetch(`${fakeGemini}/calls`)).text());

const test = base.extend<{ owner: Account; other: Account }>({
  owner: async ({}, use) => {
    const account = await createAccount('kit-owner');
    await use(account);
    await deleteAccount(account);
  },
  other: async ({}, use) => {
    const account = await createAccount('kit-other');
    await use(account);
    await deleteAccount(account);
  },
});

const resume = `Maria Souza
maria@exemplo.test

# Experiência
Ação Digital — Engenheira Frontend Sênior (2021–2024)
- Reduziu o tempo de carregamento em 40% migrando para Next.js.
- Liderou 4 pessoas no time de design system.
Coração Labs — Desenvolvedora (2018–2021)
- Aumentou a cobertura de testes para 85%.

# Formação
Ciência da Computação — USP (2014–2018)`;
const description =
  'Buscamos pessoa com experiência em React e Next.js. Diferencial: design system e testes.';

// The rest of /opportunities/[jobId] predates this PR (badges and Card text contrast in the
// light theme, tracked in TESTING.md); the scan covers the new kit section.
const KIT_SCOPE = '#application-kit';
const kitRegion = (page: Page) => page.getByRole('region', { name: 'Kit de candidatura' });
const generate = (page: Page) =>
  kitRegion(page).getByRole('button', { name: 'Gerar kit de candidatura' });

async function openJob(page: Page, account: Account, jobId: string) {
  await page.goto(`/opportunities/${jobId}?profileId=${account.profileId}`);
  await expect(kitRegion(page)).toBeVisible();
  await page.waitForLoadState('networkidle');
}

test('without a base résumé the page links to the editor and never calls Gemini', async ({
  page,
  owner,
}) => {
  const jobId = await seedManualJob(owner, {
    title: 'Frontend Engineer',
    company: 'Acme',
    description,
  });
  const before = await geminiCalls();
  await signIn(page, owner);
  await openJob(page, owner, jobId);
  await expect(
    kitRegion(page).getByText('Este perfil ainda não tem currículo-base.'),
  ).toBeVisible();
  await expect(
    kitRegion(page).getByRole('link', { name: 'Cadastrar currículo-base' }),
  ).toHaveAttribute('href', `/profiles/resume?profileId=${owner.profileId}`);
  await expect(generate(page)).toHaveCount(0);
  expect(await geminiCalls()).toBe(before);
});

test('generates a kit only from résumé facts, keeps it after reload and exports the PDF', async ({
  page,
  owner,
}) => {
  await seedResume(owner, resume);
  const jobId = await seedManualJob(owner, {
    title: 'Frontend Engineer',
    company: 'Acme',
    description,
  });
  await signIn(page, owner);
  await openJob(page, owner, jobId);
  await expect(kitRegion(page).getByText(/enviamos ao Gemini o currículo-base/)).toBeVisible();
  await expectNoAxeViolations(page, [], KIT_SCOPE);
  const before = await geminiCalls();

  await kitRegion(page)
    .getByLabel('Perguntas do formulário (opcional)')
    .fill('1. Fale sobre performance web.\n2. Qual é a sua pretensão salarial?');
  await generate(page).dblclick();
  const latest = kitRegion(page).getByRole('article', { name: 'Kit gerado agora' });
  await expect(latest).toBeVisible();
  expect(await geminiCalls(), 'a double click calls Gemini once').toBe(before + 1);

  const tailored = latest.locator('pre').first();
  await expect(tailored).toContainText('Maria Souza');
  // The fake reverses blocks: Coração Labs now comes first, each result stays with its company.
  const text = (await tailored.textContent()) ?? '';
  expect(text.indexOf('Coração Labs')).toBeLessThan(text.indexOf('Ação Digital'));
  for (const line of text
    .split('\n')
    .map((l) => l.replace(/^#\s+|^-\s+/, '').trim())
    .filter(Boolean))
    expect(resume).toContain(line);

  await expect(latest.getByText('Olá, equipe Acme.')).toBeVisible();
  await expect(latest.getByText('Fale sobre performance web.')).toBeVisible();
  const salary = latest.getByRole('listitem').filter({ hasText: 'pretensão salarial' });
  await expect(salary.getByText('Precisa da sua resposta')).toBeVisible();
  await expect(kitRegion(page).getByRole('link', { name: /site da vaga/ })).toHaveAttribute(
    'href',
    /vagas\.example\.test/,
  );
  await expectNoAxeViolations(page, [], KIT_SCOPE);

  const downloadEvent = page.waitForEvent('download');
  await latest.getByRole('button', { name: 'Baixar PDF do currículo adaptado' }).click();
  const bytes = new Uint8Array(await readFile(await (await downloadEvent).path()));
  const { text: pdfText } = await extractText(await getDocumentProxy(bytes), { mergePages: true });
  expect(pdfText).toContain('Aumentou a cobertura de testes para 85%.');

  await page.reload();
  await expect(kitRegion(page).getByRole('article', { name: 'Último kit' })).toContainText(
    'Olá, equipe Acme.',
  );
});

test('a failed or unfaithful generation keeps the previous kit and the résumé change is flagged', async ({
  page,
  owner,
}) => {
  await seedResume(owner, resume);
  const jobId = await seedManualJob(owner, {
    title: 'Frontend Engineer',
    company: 'Acme',
    description,
  });
  await signIn(page, owner);
  await openJob(page, owner, jobId);
  await generate(page).click();
  await expect(kitRegion(page).getByRole('article', { name: 'Kit gerado agora' })).toBeVisible();

  await renameJob(jobId, 'Frontend Engineer [falha]');
  await openJob(page, owner, jobId);
  await generate(page).click();
  await expect(kitRegion(page).getByRole('alert')).toContainText('temporariamente indisponível');
  await expect(kitRegion(page).getByRole('alert')).toContainText(
    'A versão anterior continua abaixo.',
  );
  await expect(kitRegion(page).getByRole('article', { name: 'Último kit' })).toContainText(
    'Olá, equipe Acme.',
  );

  await renameJob(jobId, 'Frontend Engineer [invenção]');
  await openJob(page, owner, jobId);
  await generate(page).click();
  await expect(kitRegion(page).getByRole('alert')).toContainText('kit confiável');
  await expect(kitRegion(page)).not.toContainText('AWS');
  await expect(kitRegion(page).getByRole('article', { name: 'Último kit' })).toBeVisible();

  await seedResume(owner, `${resume}\n- Nova linha editada depois.`);
  await openJob(page, owner, jobId);
  await expect(kitRegion(page).getByText('Currículo alterado depois desta versão')).toBeVisible();
});

test('another account cannot see the job, its kit or generate one', async ({
  browser,
  owner,
  other,
}) => {
  await seedResume(owner, resume);
  await seedResume(other, resume);
  const jobId = await seedManualJob(owner, {
    title: 'Frontend Engineer',
    company: 'Acme',
    description,
  });
  const ownerPage = await (await browser.newContext()).newPage();
  await signIn(ownerPage, owner);
  await openJob(ownerPage, owner, jobId);
  await generate(ownerPage).click();
  await expect(
    kitRegion(ownerPage).getByRole('article', { name: 'Kit gerado agora' }),
  ).toBeVisible();

  const otherPage = await (await browser.newContext()).newPage();
  await signIn(otherPage, other);
  const before = await geminiCalls();
  await otherPage.goto(`/opportunities/${jobId}?profileId=${other.profileId}`);
  await expect(otherPage.getByText('Vaga não encontrada')).toBeVisible();
  await expect(otherPage.getByText('Olá, equipe Acme.')).toHaveCount(0);
  await otherPage.goto(`/opportunities/${jobId}?profileId=${owner.profileId}`);
  await expect(otherPage.getByText('Perfil indisponível.')).toBeVisible();
  expect(await geminiCalls()).toBe(before);
});
