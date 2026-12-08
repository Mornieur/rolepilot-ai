import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { expect, type Page } from '@playwright/test';

import { readLocalSupabase } from './local-supabase';

export type Account = { userId: string; email: string; password: string; profileId: string };

function admin() {
  const { apiUrl, serviceRoleKey } = readLocalSupabase();
  return createClient(apiUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Creates a disposable confirmed user, its RolePilot account and one frontend profile. */
export async function createAccount(label: string): Promise<Account> {
  const client = admin();
  const email = `e2e-${label}-${randomUUID().slice(0, 8)}@rolepilot.test`;
  const password = `E2e-${randomUUID()}`;
  const created = await client.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error || !created.data.user) throw created.error ?? new Error('user not created');
  const userId = created.data.user.id;
  const account = await client
    .from('app_users')
    .insert({ user_id: userId, role: 'user', display_name: `E2E ${label}` });
  if (account.error) throw account.error;
  const profile = await client
    .from('candidate_profiles')
    .insert({
      user_id: userId,
      name: `Perfil E2E ${label}`,
      desired_roles: ['Frontend Engineer'],
      accepted_seniorities: ['senior'],
      required_skills: ['React', 'TypeScript'],
      preferred_skills: ['Next.js'],
      excluded_skills: [],
      accepted_work_models: ['remote'],
      locations: ['Brazil'],
    })
    .select('id')
    .single();
  if (profile.error) throw profile.error;
  return { userId, email, password, profileId: profile.data.id };
}

/** Removes the profile (cascading its manual jobs and decisions) and then the user. */
export async function deleteAccount(account: Account) {
  const client = admin();
  const profiles = await client.from('candidate_profiles').delete().eq('user_id', account.userId);
  if (profiles.error) throw profiles.error;
  const user = await client.auth.admin.deleteUser(account.userId);
  if (user.error) throw user.error;
}

export async function signIn(page: Page, account: Account) {
  await page.goto('/login');
  await page.getByLabel(/^E-mail/).fill(account.email);
  await page.getByLabel(/^Senha/).fill(account.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/** Stores a confirmed base résumé for the account's profile, as the E2 editor would. */
export async function seedResume(account: Account, content: string) {
  const { error } = await admin()
    .from('candidate_resumes')
    .upsert(
      { profile_id: account.profileId, content, source: 'pasted' },
      { onConflict: 'profile_id' },
    );
  if (error) throw error;
}

/** Adds a manual job owned by the account's profile and returns its id. */
export async function seedManualJob(
  account: Account,
  job: { title: string; company: string; description: string },
) {
  const externalId = randomUUID();
  const { data, error } = await admin()
    .from('jobs')
    .insert({
      provider: 'manual',
      owner_profile_id: account.profileId,
      company_name: job.company,
      source_platform: 'other',
      external_id: externalId,
      title: job.title,
      description_text: job.description,
      original_url: `https://vagas.example.test/${externalId}`,
    })
    .select('id')
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function renameJob(jobId: string, title: string) {
  const { error } = await admin().from('jobs').update({ title }).eq('id', jobId);
  if (error) throw error;
}
