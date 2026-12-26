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

/** Stores a saved AI analysis of the job, as the analysis action would. */
export async function seedAnalysis(account: Account, jobId: string) {
  const { error } = await admin()
    .from('job_ai_analyses')
    .insert({
      profile_id: account.profileId,
      job_id: jobId,
      provider: 'gemini',
      model: 'e2e-fake-model',
      schema_version: '1',
      recommendation: 'apply',
      confidence: 'medium',
      input_fingerprint: 'e2e-other-context',
      result: {
        recommendation: 'apply',
        confidence: 'medium',
        summary: 'Análise fictícia.',
        strengths: [{ title: 'React', evidence: 'O anúncio cita React.' }],
        gaps: [],
        risks: [],
        interviewFocus: [],
        deterministicAssessment: { score: 70, eligible: true },
      },
    });
  if (error) throw error;
}

/** Stores a finished company research with long content, as the research action would. */
export async function seedDossier(account: Account, jobId: string) {
  const sourceId = randomUUID();
  const long = 'Texto extenso para conferir quebra de linha e leitura em telas pequenas. '.repeat(
    4,
  );
  const unknown = { level: 'unknown', explanation: 'No provider finding.' };
  const topic = (name: string) => ({
    topic: name,
    why: long,
    evidence: [{ sourceId, classification: 'known' }],
  });
  const researchedAt = new Date().toISOString();
  const { error } = await admin().rpc('persist_completed_opportunity_research_dossier', {
    p_profile_id: account.profileId,
    p_job_id: jobId,
    p_schema_version: '2',
    p_research_fingerprint: 'e2e-other-context',
    p_structured_result: {
      opportunitySummary: `Resumo da oportunidade. ${long}`,
      company: {
        overview: long,
        // The research returns whole sentences as labels, not only short tags.
        categories: [
          { label: 'SaaS', confidence: 'known', evidence: [] },
          { label: long.slice(0, 80).trim(), confidence: 'likely', evidence: [] },
        ],
        businessModel: 'SaaS',
        stage: 'Unknown.',
        publicPrivateStatus: 'Capital fechado',
        size: 'Médio porte',
        markets: ['Brasil'],
        engineeringContext: 'React',
      },
      companyMoment: { knownFacts: [long], recentDevelopments: [], inferences: [], unknowns: [] },
      compensation: {
        observations: [],
        estimatedRange: null,
        currencyUnit: null,
        components: [],
        confidence: 'low',
        conflicts: [],
        unknowns: ['Faixa não divulgada.'],
      },
      hiringProcess: {
        officialKnownStages: ['Entrevista técnica.'],
        anecdotalReportedStages: ['Conversa com a liderança.'],
        likelyExpectations: [],
        confidence: 'medium',
      },
      preparation: {
        mustReview: [topic('TypeScript')],
        shouldReview: [topic('Acessibilidade')],
        optional: [],
        behavioral: [],
        companyKnowledge: [],
      },
      candidateFit: {
        alreadyStrong: ['Experiência com React.'],
        refresh: ['GraphQL.'],
        realGaps: ['Arquitetura distribuída.'],
        unknowns: [],
      },
      careerImpact: {
        technicalGrowth: { level: 'strong', explanation: long },
        leadershipExposure: unknown,
        aiExposure: unknown,
        productExposure: unknown,
        internationalExposure: unknown,
        compensationUpside: unknown,
        roleScopeRisk: unknown,
      },
      applicationPositioning: {
        emphasize: ['Impacto em produto.'],
        storiesToPrepare: ['Projeto de escala.'],
        evidenceToQuantify: [],
      },
      questionsToInvestigate: ['Como o time decide prioridades?'],
      citations: [{ sourceId, classification: 'known' }],
      researchTimestamp: researchedAt,
    },
    p_synthesis_model: 'e2e-fake-model',
    p_researched_at: researchedAt,
    p_expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    p_sources: [
      {
        id: sourceId,
        tier: 1,
        source_kind: 'official',
        title: `Página de carreiras ${'com título longo '.repeat(6)}`,
        organization: 'Acme',
        domain: 'exemplo.test',
        url: `https://exemplo.test/${'carreiras-'.repeat(20)}`,
        published_at: null,
        evidence_scopes: [],
        normalized_excerpt: 'Fonte fictícia.',
        evidence_classification: 'known',
      },
    ],
  });
  if (error) throw error;
}
