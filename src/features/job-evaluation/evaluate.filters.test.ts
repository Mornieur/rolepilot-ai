import { describe, expect, it } from 'vitest';
import { canonicalText, evaluateJob, primaryRejectionReason } from './evaluate';
import type { CandidateProfile, PersistedJob } from '@/types/domain';

const profile: CandidateProfile = {
  id: 'profile-1',
  name: 'Frontend profile',
  desiredRoles: ['Frontend Engineer'],
  acceptedSeniorities: ['senior'],
  requiredSkills: ['React', 'TypeScript'],
  preferredSkills: ['GraphQL', 'C#'],
  excludedSkills: ['Java'],
  acceptedWorkModels: ['remote'],
  locations: ['Sao Paulo'],
};

function job(overrides: Partial<PersistedJob> = {}): PersistedJob {
  return {
    id: 'job-1',
    provider: 'greenhouse',
    targetCompanyId: 'company-1',
    externalId: 'external-1',
    title: 'Senior Frontend Engineer',
    location: 'Sao Paulo, Brazil',
    descriptionText: 'Remote role using React, TypeScript, GraphQL, and C#.',
    originalUrl: 'https://example.test/jobs/1',
    sourceUpdatedAt: null,
    language: 'en',
    departments: ['Engineering'],
    offices: [],
    firstSeenAt: '2026-07-01T00:00:00.000Z',
    lastSeenAt: '2026-07-02T00:00:00.000Z',
    createdAt: '2026-07-01T00:00:00.000Z',
    updatedAt: '2026-07-02T00:00:00.000Z',
    ...overrides,
  };
}

// Phase 2 filter groups. Each case states the behaviour that failed before the change.
describe('matching filter groups', () => {
  it('treats Front-end, Frontend and front end as the same term (before: "Front-end" did not match "Frontend")', () => {
    expect(canonicalText('Front-end')).toBe('frontend');
    expect(canonicalText('Next.js / NodeJS / React.js')).toBe('nextjs nodejs react');
    const spelled = {
      ...profile,
      desiredRoles: ['Front-end Engineer'],
      requiredSkills: ['React.js'],
    };
    const result = evaluateJob(spelled, job({ title: 'Senior Frontend Engineer' }));
    expect(result.titleMatch.matched).toBe(true);
    expect(result.matchedRequiredKeywords).toEqual(['react']);
    expect(result.eligible).toBe(true);
  });

  it('tells Tech Lead, Manager, Staff and Head apart (before: all were "staff")', () => {
    const detected = (title: string) =>
      evaluateJob(profile, job({ title })).seniorityMatch.detectedSeniorities;
    expect(detected('Staff Frontend Engineer')).toEqual(['staff']);
    expect(detected('Frontend Tech Lead')).toEqual(['lead']);
    expect(detected('Engineering Manager, Frontend')).toEqual(['manager']);
    expect(detected('Head of Frontend')).toEqual(['head']);
    expect(detected('Principal Frontend Engineer')).toEqual(['staff']);
  });

  it('uses seniority only for the score unless the profile makes it blocking', () => {
    const lead = job({ title: 'Frontend Tech Lead' });
    expect(evaluateJob(profile, lead).eligible).toBe(true);
    const blocking = evaluateJob({ ...profile, seniorityBlocking: true }, lead);
    expect(blocking.eligible).toBe(false);
    expect(blocking.reasons).toContainEqual(
      expect.objectContaining({ code: 'seniority', outcome: 'fail' }),
    );
    // A title with no seniority is never discarded for it.
    expect(
      evaluateJob({ ...profile, seniorityBlocking: true }, job({ title: 'Frontend Engineer' }))
        .eligible,
    ).toBe(true);
  });

  it('separates "remoto" from "remoto elegível para o Brasil"', () => {
    const usOnly = job({
      location: 'Remote - United States',
      descriptionText: 'Remote role using React and TypeScript.',
    });
    expect(evaluateJob(profile, usOnly).eligible).toBe(true);
    const brazilOnly = { ...profile, remoteScope: 'brazil' as const };
    const blocked = evaluateJob(brazilOnly, usOnly);
    expect(blocked.eligible).toBe(false);
    expect(primaryRejectionReason(blocked)).toBe('remote-scope');
    expect(evaluateJob(brazilOnly, job({ location: 'Remote - LATAM' })).eligible).toBe(true);
    // Unknown country: kept, with a warning to confirm.
    const unknown = evaluateJob(brazilOnly, job({ location: 'Remote' }));
    expect(unknown.eligible).toBe(true);
    expect(unknown.reasons).toContainEqual(
      expect.objectContaining({ code: 'remote-scope', outcome: 'neutral' }),
    );
  });

  it('applies the configured required-skill coverage instead of a fixed 50%', () => {
    const halfSkills = job({ descriptionText: 'Remote role using React only.' });
    expect(evaluateJob(profile, halfSkills).eligible).toBe(true);
    const strict = evaluateJob({ ...profile, requiredCoveragePercent: 100 }, halfSkills);
    expect(strict.eligible).toBe(false);
    expect(strict.reasons).toContainEqual(
      expect.objectContaining({
        code: 'required',
        message: expect.stringContaining('mínimo 100%'),
      }),
    );
    const noSkills = job({ descriptionText: 'Remote role.' });
    expect(evaluateJob({ ...profile, requiredCoveragePercent: 0 }, noSkills).eligible).toBe(true);
  });

  it('gives every discarded job exactly one main reason', () => {
    const several = job({ title: 'Backend Engineer', descriptionText: 'Remote Java role.' });
    const result = evaluateJob(profile, several);
    expect(result.reasons.filter((reason) => reason.outcome === 'fail').length).toBeGreaterThan(1);
    expect(primaryRejectionReason(result)).toBe('excluded');
    expect(primaryRejectionReason(evaluateJob(profile, job()))).toBeNull();
  });

  it('reads the country from the location first and keeps LATAM-wide doubts as a warning', () => {
    const brazilOnly = { ...profile, remoteScope: 'brazil' as const };
    const outcome = (
      location: string,
      descriptionText = 'Remote role using React and TypeScript.',
    ) => evaluateJob(brazilOnly, job({ location, descriptionText })).eligible;
    expect(outcome('Remote - US (anywhere in the US)')).toBe(false);
    expect(
      outcome(
        'Remote - United States',
        'Remote role using React and TypeScript. Customers in Brazil.',
      ),
    ).toBe(false);
    expect(outcome('Remote - Worldwide')).toBe(true);
    expect(outcome('Remote', 'Remote role using React and TypeScript, hiring in LATAM.')).toBe(
      true,
    );
    // Another Latin American country: not proof of exclusion, so it stays with a warning.
    expect(outcome('Remote - Mexico')).toBe(true);
  });

  it('keeps a remote job restricted abroad when it also offers an accepted model, with an accurate message', () => {
    const brazilHybrid = {
      ...profile,
      remoteScope: 'brazil' as const,
      acceptedWorkModels: ['remote', 'hybrid'] as const,
    };
    const result = evaluateJob(
      { ...brazilHybrid, acceptedWorkModels: [...brazilHybrid.acceptedWorkModels] },
      job({
        location: 'Remote - United States; Hybrid in Sao Paulo',
        descriptionText: 'Remote or hybrid role using React and TypeScript.',
      }),
    );
    expect(result.eligible).toBe(true);
    expect(result.reasons).toContainEqual(
      expect.objectContaining({
        code: 'remote-scope',
        outcome: 'neutral',
        message: 'Remoto restrito a outro país, mas a vaga também oferece outro modelo aceito.',
      }),
    );
  });

  it('discards offices abroad, not only remote jobs, when the profile asks for Brazil', () => {
    const brazil = {
      ...profile,
      remoteScope: 'brazil' as const,
      acceptedWorkModels: ['remote' as const, 'hybrid' as const],
    };
    const at = (location: string, descriptionText = 'Hybrid role using React and TypeScript.') =>
      evaluateJob(brazil, job({ location, descriptionText }));
    expect(at('New York, New York, United States').eligible).toBe(false);
    expect(primaryRejectionReason(at('Mexico City, Mexico'))).toBe('remote-scope');
    // Some boards attach every office of the company to each posting: the location decides.
    expect(
      evaluateJob(
        brazil,
        job({
          location: 'New York, United States',
          offices: ['São Paulo'],
          descriptionText: 'Hybrid React and TypeScript.',
        }),
      ).eligible,
    ).toBe(false);
    expect(at('Miami, Florida', 'React and TypeScript.').eligible).toBe(false);
    for (const place of ['São Paulo', 'BR', 'Barueri/SP', 'Brazil, United States and Europe'])
      expect(at(place).eligible).toBe(true);
    expect(
      evaluateJob({ ...brazil, remoteScope: 'any' }, job({ location: 'Canada' })).eligible,
    ).toBe(true);
  });

  it('reads Full Stack and Backend exclusions as the role, not as a mention in the text', () => {
    const noServer = { ...profile, excludedSkills: ['Full Stack', 'Backend'] };
    const accepts = (title: string, descriptionText = 'Remote React TypeScript frontend role.') =>
      evaluateJob(noServer, job({ title, descriptionText })).eligible;
    expect(accepts('Desenvolvedor(a) Fullstack Pleno')).toBe(false);
    expect(accepts('Engenheiro(a) de Software (.NET)')).toBe(false);
    expect(accepts('Software Engineer Pleno Node.js/C#')).toBe(false);
    expect(accepts('Software Engineer', 'Remote full-stack role with React frontend.')).toBe(false);
    expect(accepts('Software Engineer')).toBe(true);
    // An AI title whose text describes a full stack job is a full stack job.
    const ai = { ...noServer, desiredRoles: ['AI Engineer'] };
    const aiJob = (descriptionText: string) =>
      evaluateJob(ai, job({ title: 'Pessoa Desenvolvedora IA Sênior', descriptionText })).eligible;
    expect(aiJob('Vaga remota: aplicações Full Stack com Python e React.')).toBe(false);
    expect(aiJob('Vaga remota: agentes de IA com React e TypeScript.')).toBe(true);
    expect(
      accepts('Engenheiro de Software', 'Vaga remota com foco em back-end. Diferencial: React.'),
    ).toBe(false);
    expect(accepts('Engenheiro de Software', 'Vaga remota, React, com o time de backend.')).toBe(
      true,
    );
    expect(
      accepts('Frontend Engineer', 'Remote React role next to backend and full stack teams.'),
    ).toBe(true);
  });

  it.each([
    ['Inglês avançado.', false],
    ['Ingl&ecirc;s avan&ccedil;ado.', false],
    ['Inglês intermediário ou avançado.', false],
    ['Fluência em inglês para reuniões.', false],
    ['Fluent English and Portuguese, spoken and written.', false],
    ['English proficiency is required, as interviews will be conducted in English.', false],
    ['Communicates effectively in English, both written and verbally.', false],
    ['You will work with our team and the designers, and you own the UI with our users.', false],
    ['Inglês técnico.', true],
    ['Inglês para leitura de documentação técnica.', true],
    ['Será um diferencial: inglês avançado.', true],
    ['Inglês avançado é desejável.', true],
    ['Auxílio para cursos de inglês e espanhol.', true],
  ])('with English excluded, "%s" keeps the job: %s', (sentence, eligible) => {
    const noEnglish = { ...profile, excludedSkills: ['Inglês'] };
    const posting = job({ descriptionText: `Vaga remota com React e TypeScript. ${sentence}` });
    expect(evaluateJob(noEnglish, posting).eligible).toBe(eligible);
    expect(evaluateJob({ ...profile, excludedSkills: [] }, posting).eligible).toBe(true);
  });

  it('matches AI roles in both languages and still asks for the required skills', () => {
    const ai = {
      ...profile,
      desiredRoles: ['Frontend Engineer', 'AI Engineer'],
      excludedSkills: [],
    };
    const accepts = (title: string, descriptionText: string) =>
      evaluateJob(ai, job({ title, descriptionText })).eligible;
    expect(accepts('Engenheiro(a) de IA Pleno', 'Vaga remota com React e LLMs.')).toBe(true);
    expect(accepts('Senior Applied AI Engineer', 'Remote TypeScript and LLM agents.')).toBe(true);
    expect(accepts('Engenheiro de Inteligência Artificial', 'Vaga remota com Python.')).toBe(false);
  });

  it('reads abbreviated and Portuguese levels, so a senior-only profile discards them', () => {
    const seniorOnly = { ...profile, excludedSkills: [], seniorityBlocking: true };
    const accepts = (title: string) => evaluateJob(seniorOnly, job({ title })).eligible;
    expect(accepts('Desenvolvedor Front-End Pl | ReactJS')).toBe(false);
    expect(accepts('Desenvolvedor Front-End Pleno')).toBe(false);
    expect(accepts('Pessoa Desenvolvedora de Software - Estágio')).toBe(false);
    expect(accepts('Estagiário(a) Frontend Engineer')).toBe(false);
    expect(accepts('Staff Frontend Engineer')).toBe(false);
    expect(accepts('Desenvolvedor Front-End Sr')).toBe(true);
    expect(accepts('Engenheiro de Software Frontend Pleno a Sênior')).toBe(true);
    // PL/SQL is a language, not a level; without a level in the title the job stays.
    expect(accepts('Frontend Engineer PL/SQL')).toBe(true);
    expect(accepts('Frontend Engineer')).toBe(true);
  });

  it('reads "AI" and "IA" in either order as the AI Engineer role', () => {
    const ai = { ...profile, desiredRoles: ['AI Engineer'] };
    for (const title of ['IA Engineer Senior', 'Engenheiro de AI Sênior'])
      expect(evaluateJob(ai, job({ title })).eligible).toBe(true);
  });

  it('does not read "Lead Generation" as a Tech Lead title', () => {
    const detected = (title: string) =>
      evaluateJob(profile, job({ title })).seniorityMatch.detectedSeniorities;
    expect(detected('Frontend Engineer, Lead Generation')).toEqual([]);
    expect(detected('Lead Frontend Engineer')).toEqual(['lead']);
  });
});
