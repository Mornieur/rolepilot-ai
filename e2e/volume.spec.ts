import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { test as base, expect, type Page } from '@playwright/test';

import { createAccount, deleteAccount, signIn, type Account } from './support/accounts';
import { readLocalSupabase } from './support/local-supabase';

/**
 * Production regression (2026-12-08). With 763 collected jobs, the Caixa, Avaliar vagas and the
 * matching diagnostics read the profile's decisions with `job_id=in.(<every id>)`: a ~30 KB
 * URL that the Supabase gateway rejected (HTTP 400 in production, 414 from the local gateway)
 * before PostgREST saw it. This seeds a comparable volume in the disposable local stack (1,200
 * collected jobs, a third closed, 300 decisions, manual jobs for two profiles) and opens the
 * three screens through the real local gateway.
 */
const JOBS = 1200;
const DECISIONS = 300;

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

type Seed = { companyId: string; jobIds: string[]; title: (index: number) => string };

const test = base.extend<{ owner: Account; other: Account; seed: Seed }>({
  owner: async ({}, use) => {
    const account = await createAccount('volume-owner');
    // The matching diagnostics page is admin-only.
    must(await admin().from('app_users').update({ role: 'admin' }).eq('user_id', account.userId));
    await use(account);
    await deleteAccount(account);
  },
  other: async ({}, use) => {
    const account = await createAccount('volume-other');
    await use(account);
    await deleteAccount(account);
  },
  seed: async ({ owner, other }, use) => {
    const client = admin();
    const board = `e2e-volume-${randomUUID().slice(0, 8)}`;
    const company = must(
      await client
        .from('target_companies')
        .insert({ name: `Volume ${board}`, provider: 'greenhouse', board_identifier: board })
        .select('id')
        .single(),
    ) as { id: string };
    const title = (index: number) =>
      index % 10 === 0 ? `Senior Frontend Engineer ${index}` : `Backend Engineer ${index}`;
    const rows = Array.from({ length: JOBS }, (_, index) => ({
      provider: 'greenhouse',
      target_company_id: company.id,
      external_id: `${board}-${index}`,
      title: title(index),
      location: 'Brazil (Remote)',
      description_text: 'React, TypeScript and Next.js for a remote product team in Brazil.',
      original_url: `https://jobs.example.test/${board}/${index}`,
      is_active: index % 3 !== 0,
      missing_successful_runs: index % 3 === 0 ? 3 : 0,
      closed_at: index % 3 === 0 ? new Date().toISOString() : null,
    }));
    const jobIds: string[] = [];
    for (let start = 0; start < rows.length; start += 400) {
      const inserted = must(
        await client
          .from('jobs')
          .insert(rows.slice(start, start + 400))
          .select('id'),
      ) as Array<{ id: string }>;
      jobIds.push(...inserted.map((row) => row.id));
    }
    const manual = (account: Account, count: number) =>
      Array.from({ length: count }, (_, index) => ({
        provider: 'manual',
        owner_profile_id: account.profileId,
        company_name: `Manual ${account.email.slice(4, 16)}`,
        source_platform: 'other',
        external_id: randomUUID(),
        title: `Manual Frontend Engineer ${index}`,
        description_text: 'React and TypeScript, remote in Brazil.',
        original_url: `https://manual.example.test/${randomUUID()}`,
      }));
    must(await client.from('jobs').insert([...manual(owner, 10), ...manual(other, 5)]));
    must(
      await client.from('job_user_statuses').insert(
        jobIds.slice(0, DECISIONS).map((jobId, index) => ({
          profile_id: owner.profileId,
          job_id: jobId,
          status: index % 2 ? 'saved' : 'ignored',
        })),
      ),
    );
    await use({ companyId: company.id, jobIds, title });
    // Cascades the collected jobs and their decisions.
    must(await client.from('target_companies').delete().eq('id', company.id));
  },
});

/** No section-failure notice and no generic "indisponível" alert anywhere on the page. */
async function expectNoUnavailableSection(page: Page) {
  await expect(
    page.getByText(/indispon[ií]vel|Algo deu errado|Não conseguimos carregar/),
  ).toHaveCount(0);
}

test('the old id-list read is rejected by the gateway at this volume', async ({ seed, owner }) => {
  const { apiUrl, serviceRoleKey } = readLocalSupabase();
  const url = `${apiUrl}/rest/v1/job_user_statuses?select=job_id,status&profile_id=eq.${owner.profileId}&job_id=in.(${seed.jobIds.slice(0, 763).join(',')})`;
  const response = await fetch(url, {
    headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
  });
  // Documents the root cause: production answered 400, the local gateway answers 414.
  expect(url.length).toBeGreaterThan(28_000);
  expect([400, 414]).toContain(response.status);
});

test('Início, Caixa, Avaliar vagas and the matching diagnostics load with 1,200 jobs and 300 decisions', async ({
  page,
  owner,
  seed,
}) => {
  test.setTimeout(180_000);
  expect(seed.jobIds).toHaveLength(JOBS);
  await signIn(page, owner);

  // Início counts every decision, paged: 200 of the 300 are on active jobs (100 saved, 100
  // ignored); the 100 on closed jobs stay out of the counts.
  await page.goto(`/?profileId=${owner.profileId}`);
  await expect(page.getByLabel('Perfil de candidatura')).toHaveValue(owner.profileId);
  await expectNoUnavailableSection(page);
  const decisions = page.getByLabel('Decisões sobre vagas');
  await expect(
    decisions.getByText('Salvas (todas as ativas)', { exact: true }).locator('..'),
  ).toContainText('100');
  await expect(decisions.getByText('Ignoradas', { exact: true }).locator('..')).toContainText(
    '100',
  );

  await page.goto(`/inbox?profileId=${owner.profileId}`);
  await expect(page.getByRole('heading', { name: 'Caixa de oportunidades' })).toBeVisible();
  await expectNoUnavailableSection(page);
  // The profile's manual jobs are part of its Caixa; the other profile's are not.
  await expect(page.getByText('Manual Frontend Engineer 0').first()).toBeVisible();

  await page.goto(`/jobs/evaluate?profileId=${owner.profileId}`);
  await expect(page.getByRole('heading', { name: 'Avaliar vagas' })).toBeVisible();
  await expectNoUnavailableSection(page);
  // Closed jobs stay out of the default list.
  await expect(page.getByText(seed.title(0), { exact: true })).toHaveCount(0);
  await expect(page.getByText(seed.title(10), { exact: true }).first()).toBeVisible();

  await page.goto(`/insights/matching?profileId=${owner.profileId}`);
  await expect(page.getByRole('heading', { name: 'Diagnóstico do matching' })).toBeVisible();
  await expectNoUnavailableSection(page);

  // A closed job keeps its history (the decision) but offers no candidature action.
  await page.goto(`/opportunities/${seed.jobIds[0]}?profileId=${owner.profileId}`);
  await expect(page.getByRole('heading', { name: seed.title(0) })).toBeVisible();
  await expect(page.getByText('Encerrada na fonte').first()).toBeVisible();
  await expect(page.getByText('Ignorada').first()).toBeVisible();
  await expect(
    page.getByRole('button', { name: /Pesquisar empresa|Gerar kit|Candidatar|Atualizar pesquisa/ }),
  ).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Candidatar-se' })).toHaveCount(0);
});

test('another profile never sees the owner manual jobs or decisions at this volume', async ({
  page,
  other,
  seed,
}) => {
  test.setTimeout(120_000);
  expect(seed.jobIds).toHaveLength(JOBS);
  await signIn(page, other);
  await page.goto(`/inbox?profileId=${other.profileId}`);
  await expect(page.getByRole('heading', { name: 'Caixa de oportunidades' })).toBeVisible();
  await expectNoUnavailableSection(page);
  await expect(page.getByText(/Manual Frontend Engineer/).first()).toBeVisible();
  // Five manual jobs of its own, none of the owner's ten.
  await expect(page.getByRole('heading', { name: /Manual Frontend Engineer/ })).toHaveCount(5);
});
