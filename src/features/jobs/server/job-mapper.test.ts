import { describe, expect, it } from 'vitest';
import {
  isJobVisibleToProfile,
  jobCompanyName,
  previewToJobFields,
  toPersistedJob,
} from './job-mapper';

describe('persisted job mapping', () => {
  it('cleans a collected description stored with HTML and leaves a manual one as it was typed', () => {
    const row = {
      id: 'job',
      provider: 'greenhouse',
      target_company_id: 'company',
      external_id: '1',
      title: 'Engineer',
      location: null,
      description_text: '<p class="x">Experi&ecirc;ncia com React</p>',
      original_url: 'https://example.test',
      source_updated_at: null,
      language: null,
      departments: null,
      offices: null,
      first_seen_at: 'a',
      last_seen_at: 'b',
      created_at: 'c',
      updated_at: 'd',
    };
    expect(toPersistedJob(row).descriptionText).toBe('Experiência com React');
    const manual = {
      ...row,
      provider: 'manual',
      target_company_id: null,
      owner_profile_id: 'profile',
      source_platform: 'linkedin',
    };
    expect(toPersistedJob(manual).descriptionText).toBe(row.description_text);
  });

  it('maps rows and normalized previews without leaking database names', () => {
    const row = {
      id: 'job',
      provider: 'greenhouse',
      target_company_id: 'company',
      external_id: '1',
      title: 'Engineer',
      location: null,
      description_text: null,
      original_url: 'https://example.test',
      source_updated_at: null,
      language: null,
      departments: null,
      offices: null,
      first_seen_at: 'a',
      last_seen_at: 'b',
      created_at: 'c',
      updated_at: 'd',
    };
    expect(toPersistedJob(row)).toMatchObject({
      targetCompanyId: 'company',
      externalId: '1',
      departments: [],
    });
    expect(
      previewToJobFields({
        externalId: '1',
        provider: 'greenhouse',
        companyId: 'company',
        companyName: 'Company',
        title: 'Engineer',
        location: null,
        descriptionText: null,
        originalUrl: 'https://example.test',
        sourceUpdatedAt: null,
        language: null,
        departments: [],
        offices: [],
      }),
    ).toMatchObject({ target_company_id: 'company', external_id: '1' });
  });

  const manualRow = {
    id: 'manual-job',
    provider: 'manual',
    target_company_id: null,
    owner_profile_id: 'profile-a',
    company_name: 'Acme',
    source_platform: 'linkedin',
    external_id: '4123456789',
    title: 'Front-end',
    location: null,
    description_text: 'React',
    original_url: 'https://www.linkedin.com/jobs/view/4123456789/',
    source_updated_at: null,
    language: null,
    departments: null,
    offices: ['Remote'],
    first_seen_at: 'a',
    last_seen_at: 'b',
    created_at: 'c',
    updated_at: 'd',
  };

  it('maps a profile-owned manual job', () => {
    expect(toPersistedJob(manualRow)).toMatchObject({
      provider: 'manual',
      targetCompanyId: null,
      ownerProfileId: 'profile-a',
      companyName: 'Acme',
      sourcePlatform: 'linkedin',
    });
  });

  it('rejects rows whose provider and ownership shape disagree', () => {
    expect(() => toPersistedJob({ ...manualRow, owner_profile_id: null })).toThrow();
    expect(() => toPersistedJob({ ...manualRow, provider: 'greenhouse' })).toThrow();
    expect(() => toPersistedJob({ ...manualRow, provider: 'lever' })).toThrow();
  });

  it('shows a manual job only to its owner profile and shared jobs to everyone', () => {
    expect(isJobVisibleToProfile({ ownerProfileId: 'profile-a' }, 'profile-a')).toBe(true);
    expect(isJobVisibleToProfile({ ownerProfileId: 'profile-a' }, 'profile-b')).toBe(false);
    expect(isJobVisibleToProfile({ ownerProfileId: null }, 'profile-b')).toBe(true);
  });

  it('prefers the manual company name over the monitored company lookup', () => {
    const names = new Map([['company', 'Monitored']]);
    expect(jobCompanyName({ companyName: 'Acme', targetCompanyId: null }, names, '?')).toBe('Acme');
    expect(jobCompanyName({ companyName: null, targetCompanyId: 'company' }, names, '?')).toBe(
      'Monitored',
    );
    expect(jobCompanyName({ companyName: null, targetCompanyId: null }, names, '?')).toBe('?');
  });
});
