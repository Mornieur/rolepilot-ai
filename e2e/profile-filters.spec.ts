import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { test as base, expect, type Page } from '@playwright/test';

import { createAccount, deleteAccount, signIn, type Account } from './support/accounts';
import { expectNoAxeViolations } from './support/axe';
import { readLocalSupabase } from './support/local-supabase';

/**
 * Phase 2: the profile filters are grouped (Obrigatório / Preferido / Excluir), "Ver impacto"
 * shows what the unsaved filters would change without saving, and the new settings persist.
 * A made-up required skill keeps the seeded jobs apart from anything else in the local database:
 * only they can be compatible, so the assertions never depend on the total of active jobs.
 */
const SKILL = `Qwk${randomUUID().slice(0, 6)}`;

function admin() {
  const { apiUrl, serviceRoleKey } = readLocalSupabase();
  return createClient(apiUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const test = base.extend<{ owner: Account; companyId: string }>({
  owner: async ({}, use) => {
    const account = await createAccount('filters');
    const { error } = await admin()
      .from('candidate_profiles')
      .update({ required_skills: [SKILL], accepted_seniorities: ['senior'] })
      .eq('id', account.profileId);
    if (error) throw error;
    await use(account);
    await deleteAccount(account);
  },
  companyId: async ({}, use) => {
    const client = admin();
    const board = `e2e-filters-${randomUUID().slice(0, 8)}`;
    const company = await client
      .from('target_companies')
      .insert({ name: `Filters ${board}`, provider: 'greenhouse', board_identifier: board })
      .select('id')
      .single();
    if (company.error) throw company.error;
    const jobs = [
      ['Senior Frontend Engineer', 'Remote - Brazil'],
      ['Senior Front-end Engineer', 'Remote - United States'],
      ['Frontend Tech Lead', 'Remote - Brazil'],
    ].map(([title, location], index) => ({
      provider: 'greenhouse',
      target_company_id: company.data.id,
      external_id: `${board}-${index}`,
      title,
      location,
      description_text: `Remote role with ${SKILL}.`,
      original_url: `https://jobs.example.test/${board}/${index}`,
    }));
    const inserted = await client.from('jobs').insert(jobs);
    if (inserted.error) throw inserted.error;
    await use(company.data.id);
    await client.from('target_companies').delete().eq('id', company.data.id);
  },
});

async function openProfile(page: Page) {
  await page.goto('/profiles');
  await page.getByText('Perfil E2E filters', { exact: true }).click();
  return page.getByRole('button', { name: 'Salvar alterações' }).locator('xpath=ancestor::form[1]');
}

test('Ver impacto shows what the unsaved filters change, and saving persists them', async ({
  page,
  owner,
  companyId,
}) => {
  expect(companyId).toBeTruthy();
  await signIn(page, owner);
  let form = await openProfile(page);
  await expect(form.getByRole('group', { name: 'Obrigatório' })).toBeVisible();
  await expect(form.getByRole('group', { name: 'Preferido' })).toBeVisible();
  await expect(form.getByRole('group', { name: 'Excluir' })).toBeVisible();

  // Remote restricted to another country drops out; nothing is saved yet.
  await form.getByLabel('Só remoto elegível para o Brasil').check();
  await form.getByRole('button', { name: 'Ver impacto' }).click();
  const impact = form.getByText(/Impacto nas \d+ vagas ativas/).locator('..');
  await expect(impact).toContainText(
    /Compatíveis com estes filtros: 2 de \d+ \(hoje, com o perfil salvo: 3\)/,
  );
  await expect(impact).toContainText('Deixariam de ser compatíveis: 1');
  await expect(impact).toContainText('Vaga restrita a outro país: 1');
  await expectNoAxeViolations(page);

  // Seniority as a blocking filter removes the Tech Lead job as well.
  await form.getByRole('checkbox', { name: 'Descartar vagas de outra senioridade' }).check();
  await form.getByRole('button', { name: 'Ver impacto' }).click();
  await expect(impact).toContainText(
    /Compatíveis com estes filtros: 1 de \d+ \(hoje, com o perfil salvo: 3\)/,
  );
  await expect(impact).toContainText('Senioridade fora das aceitas: 1');

  await page.reload();
  form = await openProfile(page);
  await expect(form.getByLabel('Só remoto elegível para o Brasil')).not.toBeChecked();

  await form.getByLabel('Só remoto elegível para o Brasil').check();
  await form.getByLabel('Cobertura mínima das competências obrigatórias (%)').fill('100');
  await form.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(form.getByText('Perfil atualizado.')).toBeVisible();

  await page.reload();
  form = await openProfile(page);
  await expect(form.getByLabel('Só remoto elegível para o Brasil')).toBeChecked();
  await expect(form.getByLabel('Cobertura mínima das competências obrigatórias (%)')).toHaveValue(
    '100',
  );
  const { data } = await admin()
    .from('candidate_profiles')
    .select('remote_scope, required_coverage_percent, seniority_blocking')
    .eq('id', owner.profileId)
    .single();
  expect(data).toEqual({
    remote_scope: 'brazil',
    required_coverage_percent: 100,
    seniority_blocking: false,
  });
});

for (const theme of ['light', 'dark'] as const)
  test(`on a phone, deleting a profile asks in a dialog first (${theme})`, async ({
    page,
    owner,
    baseURL,
  }) => {
    const { data, error } = await admin()
      .from('candidate_profiles')
      .select('*')
      .eq('id', owner.profileId)
      .single();
    if (error) throw error;
    const copy = { ...data, id: randomUUID(), name: 'Perfil descartável' };
    const inserted = await admin().from('candidate_profiles').insert(copy);
    if (inserted.error) throw inserted.error;
    const exists = async () =>
      (await admin().from('candidate_profiles').select('id').eq('id', copy.id)).data?.length;

    await page.setViewportSize({ width: 360, height: 740 });
    await page.context().addCookies([{ name: 'rolepilot-theme', value: theme, url: baseURL! }]);
    await signIn(page, owner);
    await page.goto('/profiles');
    await page.getByText('Perfil descartável', { exact: true }).click();
    await expectNoAxeViolations(page);
    if (process.env.E2E_SHOTS_DIR)
      await page.screenshot({
        path: `${process.env.E2E_SHOTS_DIR}/perfil-aberto-${theme}.png`,
        fullPage: true,
      });
    const trigger = page.getByRole('button', { name: 'Excluir perfil' });
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Excluir este perfil?' });
    await expect(dialog).toBeVisible();
    // The entry animation would lower the contrast axe measures.
    await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    await expectNoAxeViolations(page);
    const box = (await dialog.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(360);
    if (process.env.E2E_SHOTS_DIR)
      await page.screenshot({ path: `${process.env.E2E_SHOTS_DIR}/excluir-${theme}.png` });

    // Escape cancels: nothing is deleted and the focus returns.
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    expect(await exists()).toBe(1);

    await trigger.click();
    await dialog.getByRole('button', { name: 'Excluir perfil' }).click();
    await expect(page.getByText('Perfil descartável', { exact: true })).toHaveCount(0);
    expect(await exists()).toBe(0);
  });
