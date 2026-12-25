import { describe, expect, it } from 'vitest';
import { evaluateJob } from './evaluate';
import type { CandidateProfile, PersistedJob } from '@/types/domain';

const profile: CandidateProfile = {
  id: 'maria',
  name: 'Maria',
  desiredRoles: ['Frontend Engineer'],
  acceptedSeniorities: ['mid', 'senior'],
  requiredSkills: ['React', 'TypeScript'],
  preferredSkills: [],
  excludedSkills: [],
  acceptedWorkModels: ['remote', 'hybrid'],
  locations: ['Sao Paulo'],
};
const base = (title: string, descriptionText = 'React TypeScript remote') =>
  ({
    id: title,
    provider: 'greenhouse',
    targetCompanyId: 'company',
    externalId: title,
    title,
    location: 'Sao Paulo',
    descriptionText,
    originalUrl: 'https://example.test',
    sourceUpdatedAt: null,
    language: 'en',
    departments: [],
    offices: [],
    firstSeenAt: '2026-01-01',
    lastSeenAt: '2026-01-01',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  }) as PersistedJob;

const cases = [
  ['ideal React TypeScript frontend', base('Senior Frontend Engineer'), true],
  ['frontend title without React', base('Frontend Developer'), true],
  ['UI Engineer is a direct frontend title', base('UI Engineer', 'TypeScript remote'), true],
  ['UI Designer is not a frontend engineering title', base('UI Designer'), false],
  [
    'software engineer frontend-heavy',
    base('Software Engineer', 'React TypeScript frontend web remote'),
    true,
  ],
  ['full stack frontend', base('Full Stack Engineer', 'React TypeScript frontend remote'), true],
  [
    'web engineer needs frontend requirements beyond its title',
    base('Web Engineer', 'React TypeScript remote'),
    true,
  ],
  [
    'web engineer without frontend requirements is rejected',
    base('Web Engineer', 'Node.js remote'),
    false,
  ],
  [
    'design system engineer is adjacent with frontend requirements',
    base('Design System Engineer', 'React TypeScript frontend remote'),
    true,
  ],
  [
    'design system engineer without frontend requirements is rejected',
    base('Design System Engineer', 'Node.js remote'),
    false,
  ],
  ['backend only', base('Backend Engineer', 'Java Spring remote'), false],
  [
    'backend software engineer remains distant when the profile also accepts generic engineering titles',
    base('Senior Backend Software Engineer', 'Java Spring remote'),
    false,
  ],
  ['data engineer', base('Data Engineer', 'Python SQL remote'), false],
  ['cybersecurity', base('Cybersecurity Engineer', 'Security remote'), false],
  ['product manager', base('Product Manager', 'Roadmap remote'), false],
  ['sales', base('Sales Executive', 'Pipeline remote'), false],
  ['account executive', base('Account Executive', 'Pipeline remote'), false],
  ['customer success', base('Customer Success Manager', 'Customer retention remote'), false],
  ['HR', base('HR Business Partner', 'People remote'), false],
  ['finance', base('Finance Analyst', 'Excel remote'), false],
  ['operations', base('Operations Manager', 'Process improvement remote'), false],
  ['legal', base('Legal Counsel', 'Contracts remote'), false],
  ['data analyst', base('Data Analyst', 'SQL dashboards remote'), false],
  ['mid versus senior', base('Senior Frontend Engineer'), true],
  ['senior versus mid', base('Mid Frontend Engineer'), true],
  ['remote Portugal', { ...base('Frontend Engineer'), location: 'Portugal (Remote)' }, true],
  [
    'hybrid Sao Paulo',
    {
      ...base('Frontend Engineer'),
      location: 'Sao Paulo (Hybrid)',
      descriptionText: 'React TypeScript hybrid',
    },
    true,
  ],
  [
    'on-site outside Sao Paulo',
    {
      ...base('Frontend Engineer'),
      location: 'Rio de Janeiro',
      descriptionText: 'React TypeScript onsite',
    },
    false,
  ],
  [
    'unknown location',
    { ...base('Frontend Engineer'), location: null, descriptionText: 'React TypeScript' },
    true,
  ],
  ['unknown seniority', base('Frontend Engineer'), true],
  ['partial required skills', base('Frontend Engineer', 'React remote'), true],
  ['zero required skills', base('Frontend Engineer', 'CSS HTML remote'), false],
  ['UI design-system role', base('UI Engineer', 'React TypeScript design system remote'), true],
] as const;

describe('matching quality fixture dataset', () => {
  it.each(cases)('%s follows the documented eligibility policy', (_name, job, eligible) => {
    expect(evaluateJob(profile, job).eligible).toBe(eligible);
  });
  it('records partial skill coverage as a warning and hard rejections as failures', () => {
    expect(evaluateJob(profile, base('Frontend Engineer', 'React remote')).reasons).toContainEqual(
      expect.objectContaining({ code: 'required-partial', outcome: 'neutral' }),
    );
    expect(evaluateJob(profile, base('Sales Executive', 'Pipeline remote')).reasons).toContainEqual(
      expect.objectContaining({ code: 'title', outcome: 'fail' }),
    );
  });
  it('requires frontend evidence for a generic software-engineering target', () => {
    const genericEngineeringProfile = {
      ...profile,
      desiredRoles: [...profile.desiredRoles, 'Software Engineer'],
    };

    expect(
      evaluateJob(
        genericEngineeringProfile,
        base('Senior Backend Software Engineer', 'Java Spring remote'),
      ).titleMatch.matched,
    ).toBe(false);
    expect(
      evaluateJob(
        genericEngineeringProfile,
        base('Senior Software Engineer', 'React TypeScript frontend remote'),
      ).eligible,
    ).toBe(true);
    expect(
      evaluateJob(
        genericEngineeringProfile,
        base('Senior Software Engineer - Android', 'React TypeScript UI design system remote'),
      ).titleMatch.matched,
    ).toBe(false);
  });

  const frontend = 'React TypeScript frontend remoto';
  it.each([
    ['Desenvolvedor React', 'React TypeScript remoto', true],
    ['Desenvolvedor(a) React Sênior', 'React TypeScript remoto', true],
    ['Pessoa Desenvolvedora Pleno React.js', 'React TypeScript remoto', true],
    ['Dev React Pleno', 'React TypeScript remoto', true],
    ['Engenheiro de Software', frontend, true],
    ['Engenheiro (a) de Software Sênior', frontend, true],
    ['Pessoa Engenheira de Software Pleno', frontend, true],
    ['SR Engenharia de Software', frontend, true],
    ['Desenvolvedor(a) de Software Pleno', frontend, true],
    ['Desenvolvedor Web', frontend, true],
    // Generic titles still need frontend evidence in the posting itself.
    ['Desenvolvedor(a) de Software Sênior | Java', 'Java TypeScript remoto', false],
    ['Engenheiro de Software', 'Java TypeScript desenvolvimento web remoto', false],
    ['Engenheiro de Software Backend', frontend, false],
    ['Engenheiro(a) de Software Pleno Mobile', frontend, false],
    ['Desenvolvedor React Native', 'React Native TypeScript remoto', false],
    ['Engenheiro(a) de Dados', frontend, false],
    ['Gerente de Engenharia de Software', frontend, false],
    ['Coordenador de Desenvolvimento de Software', frontend, false],
    ['Analista de Desenvolvimento de Negócios Sênior', frontend, false],
  ])('reads the Portuguese title "%s"', (title, description, eligible) => {
    expect(evaluateJob(profile, base(title, description)).eligible).toBe(eligible);
  });
  it('treats a role as the same in both languages, also when frontend is not the target', () => {
    const target = (role: string) => ({ ...profile, desiredRoles: [role] });
    const matches = (role: string, title: string) =>
      evaluateJob(target(role), base(title, 'Java TypeScript remoto')).titleMatch.matched;
    expect(matches('Engenheiro de Software', 'Pessoa Engenheira de Software')).toBe(true);
    expect(matches('Software Engineer', 'Engenheiro de Software Sênior')).toBe(true);
    expect(matches('Engenheiro de Software', 'Senior Software Engineer')).toBe(true);
    expect(matches('Desenvolvedor React', 'Senior React Developer')).toBe(true);
    expect(matches('Engenheiro de Software', 'Analista Fiscal')).toBe(false);
  });
});
