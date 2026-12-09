import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { test as base, expect, type Page } from '@playwright/test';

import { createAccount, deleteAccount, signIn, type Account } from './support/accounts';
import { expectNoAxeViolations } from './support/axe';
import { readLocalSupabase } from './support/local-supabase';

/**
 * Avaliar vagas under controlled latency: choosing a profile gives immediate feedback on the
 * button, loads only the results region (no document reload; menu, header and form stay usable)
 * and, after two quick profile switches, shows the result of the last choice even when the
 * first response arrives later.
 */
function admin() {
  const { apiUrl, serviceRoleKey } = readLocalSupabase();
  return createClient(apiUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
function must<T>(result: { data: T; error: unknown }) {
  if (result.error) throw result.error;
  return result.data;
}

type Seed = { token: string; backendProfileId: string };

const test = base.extend<{ owner: Account; seed: Seed }>({
  owner: async ({}, use) => {
    const account = await createAccount('evaluate-loading');
    await use(account);
    await deleteAccount(account);
  },
  seed: async ({ owner }, use) => {
    const client = admin();
    // A unique token keeps these jobs apart from anything else in the local database.
    const token = `Q${randomUUID().slice(0, 6)}`;
    const backend = must(
      await client
        .from('candidate_profiles')
        .insert({
          user_id: owner.userId,
          name: 'Perfil E2E backend',
          desired_roles: ['Backend Engineer'],
          accepted_seniorities: ['senior'],
          required_skills: [token, 'Golang'],
          preferred_skills: [],
          excluded_skills: [],
          accepted_work_models: ['remote'],
          locations: ['Brazil'],
        })
        .select('id')
        .single(),
    ) as { id: string };
    const board = `e2e-evaluate-${token}`;
    const company = must(
      await client
        .from('target_companies')
        .insert({ name: `Avaliar ${token}`, provider: 'greenhouse', board_identifier: board })
        .select('id')
        .single(),
    ) as { id: string };
    must(
      await client.from('jobs').insert([
        {
          provider: 'greenhouse',
          target_company_id: company.id,
          external_id: `${board}-front`,
          title: `Senior Frontend Engineer ${token}`,
          location: 'Brazil (Remote)',
          description_text: `React, TypeScript and Next.js. ${token}. Remote in Brazil.`,
          original_url: `https://jobs.example.test/${board}/front`,
        },
        {
          provider: 'greenhouse',
          target_company_id: company.id,
          external_id: `${board}-back`,
          title: `Senior Backend Engineer ${token}`,
          location: 'Brazil (Remote)',
          description_text: `Golang services. ${token}. Remote in Brazil.`,
          original_url: `https://jobs.example.test/${board}/back`,
        },
      ]),
    );
    await use({ token, backendProfileId: backend.id });
    must(await client.from('target_companies').delete().eq('id', company.id));
  },
});

/** Delays every request for the Avaliar page of a profile (document or RSC payload). */
async function delayProfiles(page: Page, delays: Record<string, number>) {
  await page.route(
    (url) => url.pathname === '/jobs/evaluate' && url.searchParams.has('profileId'),
    async (route) => {
      const profileId = new URL(route.request().url()).searchParams.get('profileId') ?? '';
      await new Promise((resolve) => setTimeout(resolve, delays[profileId] ?? 0));
      await route.continue();
    },
  );
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test('gives immediate feedback and loads only the results region', async ({
  page,
  owner,
  seed,
}) => {
  await signIn(page, owner);
  await page.goto('/jobs/evaluate');
  // Survives client-side navigation, lost on a document reload.
  await page.evaluate(() => ((window as unknown as { marker: number }).marker = 1));
  await delayProfiles(page, { [owner.profileId]: 2500 });

  const profile = page.getByRole('combobox', { name: 'Perfil', exact: true });
  await profile.selectOption(owner.profileId);
  const submit = page.getByRole('button', { name: /Avaliar vagas|Avaliando/ });
  await submit.click();

  // Immediate feedback on the button while the response is still delayed.
  await expect(submit).toHaveAccessibleName(/Avaliando/, { timeout: 1000 });
  await expect(submit).toHaveAttribute('aria-busy', 'true');
  // The results region announces the loading; header, menu and form stay on screen and usable.
  await expect(page.getByRole('status').filter({ hasText: /Avaliando as vagas/ })).toBeVisible({
    timeout: 1000,
  });
  await expect(page.getByRole('heading', { name: 'Avaliar vagas', level: 1 })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible();
  await expect(profile).toBeEnabled();

  await expect(page.getByText(`Senior Frontend Engineer ${seed.token}`)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`profileId=${owner.profileId}`));
  await expect(submit).toHaveAccessibleName('Avaliar vagas');
  expect(await page.evaluate(() => (window as unknown as { marker?: number }).marker)).toBe(1);
  await expectNoAxeViolations(page);
});

test('two quick profile switches end on the last choice', async ({ page, owner, seed }) => {
  await signIn(page, owner);
  await page.goto('/jobs/evaluate');
  // The first choice answers late, after the second one.
  await delayProfiles(page, { [owner.profileId]: 3000, [seed.backendProfileId]: 300 });

  const profile = page.getByRole('combobox', { name: 'Perfil', exact: true });
  const submit = page.getByRole('button', { name: /Avaliar vagas|Avaliando/ });
  await profile.selectOption(owner.profileId);
  await submit.click();
  await sleep(200);
  await profile.selectOption(seed.backendProfileId);
  await submit.click();

  const backend = page.getByText(`Senior Backend Engineer ${seed.token}`);
  await expect(backend).toBeVisible();
  // Wait past the late response: the last choice stays on screen.
  await sleep(3500);
  await expect(page).toHaveURL(new RegExp(`profileId=${seed.backendProfileId}`));
  await expect(profile).toHaveValue(seed.backendProfileId);
  await expect(backend).toBeVisible();
  await expect(page.getByText(`Senior Frontend Engineer ${seed.token}`)).toHaveCount(0);
  await expect(submit).toHaveAccessibleName('Avaliar vagas');
});
