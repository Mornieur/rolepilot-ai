import { describe, expect, it } from 'vitest';

import { toCandidateProfile } from './profile-mapper';

describe('candidate profile row mapping', () => {
  it('maps snake_case database rows and normalizes nullable arrays', () => {
    const profile = toCandidateProfile({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Profile',
      desired_roles: ['Engineer'],
      accepted_seniorities: ['senior', 'unknown'],
      required_skills: null,
      preferred_skills: null,
      excluded_skills: [],
      accepted_work_models: ['remote', 'flexible'],
      locations: ['Brazil'],
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    });
    expect(profile).toEqual({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Profile',
      desiredRoles: ['Engineer'],
      acceptedSeniorities: ['senior'],
      requiredSkills: [],
      preferredSkills: [],
      excludedSkills: [],
      acceptedWorkModels: ['remote'],
      locations: ['Brazil'],
      // Rows from before the Phase 2 migration (no columns) get the defaults of today's behaviour.
      seniorityBlocking: false,
      remoteScope: 'any',
      requiredCoveragePercent: 50,
    });
  });

  it('maps the matching settings and ignores an unknown remote scope', () => {
    const base = {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Profile',
      desired_roles: [],
      accepted_seniorities: ['lead', 'head', 'bogus'],
      required_skills: [],
      preferred_skills: [],
      excluded_skills: [],
      accepted_work_models: [],
      locations: [],
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };
    expect(
      toCandidateProfile({
        ...base,
        seniority_blocking: true,
        remote_scope: 'brazil',
        required_coverage_percent: 75,
      }),
    ).toMatchObject({
      acceptedSeniorities: ['lead', 'head'],
      seniorityBlocking: true,
      remoteScope: 'brazil',
      requiredCoveragePercent: 75,
    });
    expect(toCandidateProfile({ ...base, remote_scope: 'mars' }).remoteScope).toBe('any');
  });
});
