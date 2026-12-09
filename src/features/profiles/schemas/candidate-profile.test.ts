import { describe, expect, it } from 'vitest';

import { candidateProfileInputSchema, parseCandidateProfileFormData } from './candidate-profile';

const validProfile = {
  name: '  Product analyst  ',
  desiredRoles: [' Data Analyst ', 'data analyst'],
  acceptedSeniorities: ['mid', 'mid'],
  requiredSkills: [' SQL ', 'Python'],
  preferredSkills: ['dbt', 'DBT'],
  excludedSkills: [],
  acceptedWorkModels: ['remote', 'remote'],
  locations: [' Brazil ', 'brazil'],
};

describe('candidate profile validation', () => {
  it('trims values and removes duplicate array entries', () => {
    const parsed = candidateProfileInputSchema.parse(validProfile);
    expect(parsed).toMatchObject({
      name: 'Product analyst',
      desiredRoles: ['Data Analyst'],
      preferredSkills: ['dbt'],
      acceptedSeniorities: ['mid'],
      locations: ['Brazil'],
    });
  });

  it('rejects empty names, list items, and unsupported literals', () => {
    const result = candidateProfileInputSchema.safeParse({
      ...validProfile,
      name: ' ',
      desiredRoles: [''],
      acceptedWorkModels: ['flexible'],
    });
    expect(result.success).toBe(false);
  });

  it('accepts empty excluded skills and normalizes comma-separated values', () => {
    const formData = new FormData();
    Object.entries({
      name: 'Maria',
      desiredRoles: 'Engineer',
      requiredSkills: 'React',
      preferredSkills: 'TypeScript, TypeScript',
      excludedSkills: '  ',
      locations: 'Brazil',
    }).forEach(([key, value]) => formData.set(key, value));
    formData.append('acceptedSeniorities', 'senior');
    formData.append('acceptedWorkModels', 'remote');

    const emptyExcluded = parseCandidateProfileFormData(formData);
    expect(emptyExcluded.success && emptyExcluded.data.excludedSkills).toEqual([]);
    formData.set('excludedSkills', 'Travel, travel, Night shifts');
    const populatedExcluded = parseCandidateProfileFormData(formData);
    expect(populatedExcluded.success && populatedExcluded.data.excludedSkills).toEqual([
      'Travel',
      'Night shifts',
    ]);
  });

  it('reads the matching settings from the form, with defaults that keep the old behaviour', () => {
    const formData = new FormData();
    Object.entries({
      name: 'Perfil',
      desiredRoles: 'Engineer',
      requiredSkills: 'React',
      locations: 'Brazil',
    }).forEach(([key, value]) => formData.set(key, value));
    formData.append('acceptedSeniorities', 'lead');
    formData.append('acceptedWorkModels', 'remote');
    const defaults = parseCandidateProfileFormData(formData);
    expect(defaults.success && defaults.data).toMatchObject({
      acceptedSeniorities: ['lead'],
      seniorityBlocking: false,
      remoteScope: 'any',
      requiredCoveragePercent: 50,
    });
    formData.set('seniorityBlocking', 'on');
    formData.set('remoteScope', 'brazil');
    formData.set('requiredCoveragePercent', '75');
    const set = parseCandidateProfileFormData(formData);
    expect(set.success && set.data).toMatchObject({
      seniorityBlocking: true,
      remoteScope: 'brazil',
      requiredCoveragePercent: 75,
    });
    formData.set('remoteScope', 'mars');
    formData.set('requiredCoveragePercent', '12.5');
    const invalid = parseCandidateProfileFormData(formData);
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      const errors = invalid.error.flatten().fieldErrors;
      expect(errors.remoteScope).toBeDefined();
      expect(errors.requiredCoveragePercent?.[0]).toBe('Use um número inteiro de 0 a 100.');
    }
  });
});
