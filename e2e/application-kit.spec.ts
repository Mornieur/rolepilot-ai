import { readFile } from 'node:fs/promises';

import { test as base, expect, type Page } from '@playwright/test';
import { extractText, getDocumentProxy } from 'unpdf';

import {
  createAccount,
  deleteAccount,
  renameJob,
  seedAnalysis,
  seedDossier,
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

const kitRegion = (page: Page) =>
  page.getByRole('region', { name: 'Currículo e kit para esta vaga' });
const generate = (page: Page) =>
  kitRegion(page).getByRole('button', { name: /^Gerar (currículo|nova versão) para esta vaga$/ });

async function openJob(page: Page, account: Account, jobId: string) {
  await page.goto(`/opportunities/${jobId}?profileId=${account.profileId}`);
  await expect(kitRegion(page)).toBeVisible();
  await page.waitForLoadState('networkidle');
}

/** The two steps a person does on the page before the résumé. */
async function prepare(account: Account, jobId: string) {
  await seedAnalysis(account, jobId);
  await seedDossier(account, jobId);
}

test('the résumé unlocks only after the analysis and the research', async ({ page, owner }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await seedResume(owner, resume);
  const jobId = await seedManualJob(owner, {
    title: 'Senior Frontend Engineer (Remote)',
    company: 'Acme',
    description: 'Vaga remota no Brasil para React e TypeScript, senior frontend engineer.',
  });
  await signIn(page, owner);
  await openJob(page, owner, jobId);
  await expect(generate(page)).toBeDisabled();
  const current = page
    .getByRole('navigation', { name: 'Etapas desta vaga' })
    .locator('[aria-current="step"]');
  await expect(current).toContainText('Analisar a vaga');
  const steps = kitRegion(page).getByRole('listitem');
  await expect(steps).toHaveText([/Falta.*Análise da vaga/, /Falta.*Pesquisa da empresa/]);
  await expectNoAxeViolations(page);

  // The real analysis button: the page notices the new analysis without a reload.
  await page.getByRole('button', { name: /Analisar/ }).click();
  await expect(steps).toHaveText([/Pronta.*Análise da vaga/, /Falta.*Pesquisa da empresa/]);
  await expect(generate(page)).toBeDisabled();

  await seedDossier(owner, jobId);
  await openJob(page, owner, jobId);
  await expect(steps).toHaveCount(0);
  await expect(current).toContainText('Gerar o currículo');
  await expect(generate(page)).toBeEnabled();
  await generate(page).click();
  await expect(kitRegion(page).getByRole('article', { name: 'Versão gerada agora' })).toBeVisible();
});

test('without a base résumé the page links to the editor and never calls Gemini', async ({
  page,
  owner,
}) => {
  const jobId = await seedManualJob(owner, {
    title: 'Frontend Engineer',
    company: 'Acme',
    description,
  });
  await prepare(owner, jobId);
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
  await prepare(owner, jobId);
  await signIn(page, owner);
  await openJob(page, owner, jobId);
  await expect(kitRegion(page).getByText(/enviamos ao Gemini o currículo-base/)).toBeVisible();
  await expectNoAxeViolations(page);
  const before = await geminiCalls();

  await kitRegion(page)
    .getByLabel('Perguntas do formulário (opcional)')
    .fill('1. Fale sobre performance web.\n2. Qual é a sua pretensão salarial?');
  await generate(page).dblclick();
  const latest = kitRegion(page).getByRole('article', { name: 'Versão gerada agora' });
  await expect(latest).toBeVisible();
  expect(await geminiCalls(), 'a double click calls Gemini once').toBe(before + 1);

  const tailored = latest.locator('pre').first();
  await expect(tailored).toContainText('Maria Souza');
  // The fake asks for everything reversed: items follow it, dated jobs keep their order.
  const text = (await tailored.textContent()) ?? '';
  expect(text.indexOf('Ação Digital')).toBeLessThan(text.indexOf('Coração Labs'));
  expect(text.indexOf('Liderou 4 pessoas')).toBeLessThan(text.indexOf('Reduziu o tempo'));
  for (const line of text
    .split('\n')
    .map((l) => l.replace(/^#\s+|^-\s+/, '').trim())
    .filter(Boolean))
    expect(resume).toContain(line);

  await latest.getByText('Carta de apresentação', { exact: true }).click();
  await latest.getByText('Respostas de formulário', { exact: true }).click();
  await expect(latest.getByText('Olá, equipe Acme.')).toBeVisible();
  await expect(latest.getByText('Fale sobre performance web.')).toBeVisible();
  const salary = latest.getByRole('listitem').filter({ hasText: 'pretensão salarial' });
  await expect(salary.getByText('Precisa da sua resposta')).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Candidatar-se' }).getByRole('link', { name: /site da vaga/ }),
  ).toHaveAttribute('href', /vagas\.example\.test/);
  await expectNoAxeViolations(page);

  const downloadEvent = page.waitForEvent('download');
  await latest.getByRole('button', { name: 'Baixar PDF do currículo adaptado' }).click();
  const bytes = new Uint8Array(await readFile(await (await downloadEvent).path()));
  const { text: pdfText } = await extractText(await getDocumentProxy(bytes), { mergePages: true });
  expect(pdfText).toContain('Aumentou a cobertura de testes para 85%.');
  expect(pdfText.trim().startsWith('Maria Souza')).toBe(true);

  // Review: the edit is what the PDF uses, survives a reload and can be undone.
  await latest.getByRole('button', { name: 'Revisar e editar currículo adaptado' }).click();
  const editor = latest.getByLabel('Revisar currículo da vaga');
  await expect(editor).toBeFocused();
  await editor.fill(`${text}\n- Linha revisada pela pessoa.`);
  await expectNoAxeViolations(page);
  await latest.getByRole('button', { name: 'Salvar revisão' }).click();
  await expect(latest.getByText('Editado por você')).toBeVisible();
  await page.reload();
  const stored = kitRegion(page).getByRole('article', { name: 'Última versão' });
  await expect(stored.locator('pre').first()).toContainText('Linha revisada pela pessoa.');
  const editedDownload = page.waitForEvent('download');
  await stored.getByRole('button', { name: 'Baixar PDF do currículo adaptado' }).click();
  const edited = new Uint8Array(await readFile(await (await editedDownload).path()));
  expect((await extractText(await getDocumentProxy(edited), { mergePages: true })).text).toContain(
    'Linha revisada pela pessoa.',
  );
  await stored.getByRole('button', { name: 'Desfazer minha edição' }).click();
  await expect(stored.getByText('Editado por você')).toHaveCount(0);
  await expect(stored.locator('pre').first()).not.toContainText('Linha revisada pela pessoa.');

  await page.reload();
  await expect(kitRegion(page).getByRole('article', { name: 'Última versão' })).toContainText(
    'Olá, equipe Acme.',
  );
});

test('on a phone, a résumé without bullets gets its kit even when the AI mixes up ids', async ({
  page,
  owner,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const plain = resume.replace(/^- /gm, '');
  await seedResume(owner, plain);
  const jobId = await seedManualJob(owner, {
    title: 'Frontend Engineer [códigos trocados]',
    company: 'Acme',
    description,
  });
  await prepare(owner, jobId);
  await signIn(page, owner);
  await openJob(page, owner, jobId);
  await generate(page).click();
  const kit = kitRegion(page).getByRole('article', { name: 'Versão gerada agora' });
  await expect(kit).toBeVisible();
  await expect(kitRegion(page).getByRole('alert')).toHaveCount(0);
  await expect(kitRegion(page)).not.toContainText('AWS');
  const text = await kit.getByLabel(/^Currículo adaptado/).innerText();
  const lines = (value: string) =>
    value
      .split('\n')
      .map((line) => line.replace(/^#\s+/, '').trim())
      .filter(Boolean)
      .sort();
  expect(lines(text)).toEqual(lines(plain));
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
  await prepare(owner, jobId);
  await signIn(page, owner);
  await openJob(page, owner, jobId);
  await generate(page).click();
  await expect(kitRegion(page).getByRole('article', { name: 'Versão gerada agora' })).toBeVisible();

  await renameJob(jobId, 'Frontend Engineer [falha]');
  await openJob(page, owner, jobId);
  await generate(page).click();
  await expect(kitRegion(page).getByRole('alert')).toContainText('temporariamente indisponível');
  await expect(kitRegion(page).getByRole('alert')).toContainText(
    'A versão anterior continua abaixo.',
  );
  await expect(kitRegion(page).getByRole('article', { name: 'Última versão' })).toContainText(
    'Olá, equipe Acme.',
  );

  await renameJob(jobId, 'Frontend Engineer [invenção]');
  await openJob(page, owner, jobId);
  await generate(page).click();
  await expect(kitRegion(page).getByRole('alert')).toContainText('kit confiável');
  await expect(kitRegion(page)).not.toContainText('AWS');
  await expect(kitRegion(page).getByRole('article', { name: 'Última versão' })).toBeVisible();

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
  await prepare(owner, jobId);
  const ownerPage = await (await browser.newContext()).newPage();
  await signIn(ownerPage, owner);
  await openJob(ownerPage, owner, jobId);
  await generate(ownerPage).click();
  await expect(
    kitRegion(ownerPage).getByRole('article', { name: 'Versão gerada agora' }),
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
