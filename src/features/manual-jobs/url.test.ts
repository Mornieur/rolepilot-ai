import { describe, expect, it } from 'vitest';

import { parseManualJobUrl } from './url';

describe('parseManualJobUrl', () => {
  it.each([
    ['https://www.linkedin.com/jobs/view/4123456789/', '4123456789'],
    [
      'https://br.linkedin.com/jobs/view/desenvolvedora-front-end-at-acme-4123456789?trk=abc',
      '4123456789',
    ],
    [
      'https://www.linkedin.com/jobs/collections/recommended/?currentJobId=4123456789',
      '4123456789',
    ],
    ['http://linkedin.com/jobs/view/4123456789', '4123456789'],
  ])('uses the LinkedIn job id from %s', (raw, id) => {
    expect(parseManualJobUrl(raw)).toEqual({
      ok: true,
      value: {
        platform: 'linkedin',
        externalId: id,
        canonicalUrl: `https://www.linkedin.com/jobs/view/${id}/`,
      },
    });
  });

  it.each([
    ['https://br.indeed.com/viewjob?jk=0123456789ABCDEF&from=serp', 'br.indeed.com'],
    ['https://br.indeed.com/vagas?q=react&vjk=0123456789abcdef', 'br.indeed.com'],
    ['https://indeed.com/rc/clk?jk=0123456789abcdef', 'www.indeed.com'],
  ])('uses the Indeed jk from %s', (raw, host) => {
    expect(parseManualJobUrl(raw)).toEqual({
      ok: true,
      value: {
        platform: 'indeed',
        externalId: '0123456789abcdef',
        canonicalUrl: `https://${host}/viewjob?jk=0123456789abcdef`,
      },
    });
  });

  it.each([
    'https://www.linkedin.com/jobs/search/?keywords=react',
    'https://www.linkedin.com/company/acme',
    'https://lnkd.in/abc123',
    'https://br.indeed.com/vagas?q=react',
    'https://br.indeed.com/viewjob?jk=not-a-key',
  ])('asks for a direct job link instead of %s', (raw) => {
    expect(parseManualJobUrl(raw)).toEqual({ ok: false, error: 'missing-job-id' });
  });

  it('identifies other job pages by their cleaned URL', () => {
    expect(
      parseManualJobUrl('https://Careers.Example.com/jobs/42?utm_source=x&ref=y&gclid=1#apply'),
    ).toEqual({
      ok: true,
      value: {
        platform: 'other',
        externalId: 'https://careers.example.com/jobs/42?ref=y',
        canonicalUrl: 'https://careers.example.com/jobs/42?ref=y',
      },
    });
  });

  it.each([
    '',
    'not a url',
    'javascript:alert(1)',
    'ftp://example.com/job',
    'https://user:pass@example.com/job',
    'https://localhost/job',
    `https://example.com/${'a'.repeat(2000)}`,
  ])('rejects %s', (raw) => {
    expect(parseManualJobUrl(raw)).toEqual({ ok: false, error: 'invalid-url' });
  });
});
