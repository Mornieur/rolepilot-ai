import { describe, expect, it } from 'vitest';

import {
  isPostOnlyJob,
  linkedInSearches,
  parseLinkedInPostUrl,
  postReferenceUrl,
  withPostReference,
} from './linkedin';
import { parseManualJobFormData } from './schema';
import { collectedJobIdentity } from './url';

const id = '7123456789012345678';

describe('LinkedIn posts', () => {
  it('reads every link shape LinkedIn copies as the same post', () => {
    for (const url of [
      `https://www.linkedin.com/posts/acme_vaga-activity-${id}-AbCd?utm_source=share`,
      `https://br.linkedin.com/feed/update/urn:li:activity:${id}/`,
      `https://www.linkedin.com/feed/update/urn%3Ali%3Aactivity%3A${id}`,
    ])
      expect(parseLinkedInPostUrl(url), url).toEqual({
        id: `activity:${id}`,
        url: `https://www.linkedin.com/feed/update/urn:li:activity:${id}/`,
      });
  });

  it('refuses other sites, credentials, scripts and pages that are not a post', () => {
    for (const url of [
      `https://linkedin.com.evil.test/feed/update/urn:li:activity:${id}/`,
      `https://user:pass@www.linkedin.com/feed/update/urn:li:activity:${id}/`,
      'javascript:alert(1)',
      'https://www.linkedin.com/in/pessoa',
      'https://www.linkedin.com/posts/%E0%A4%A',
      '',
    ])
      expect(parseLinkedInPostUrl(url), url).toBeNull();
  });

  it('keeps one reference line, only in its own format', () => {
    const post = parseLinkedInPostUrl(`https://www.linkedin.com/feed/update/urn:li:share:${id}/`)!;
    const once = withPostReference('Texto da vaga.', post);
    expect(withPostReference(once, post)).toBe(once);
    expect(postReferenceUrl(once)).toBe(post.url);
    expect(
      postReferenceUrl('Publicação de referência no LinkedIn: javascript:alert(1)'),
    ).toBeNull();
    expect(withPostReference('Texto', null)).toBe('Texto');
  });

  it('marks as unconfirmed only a job known from a post', () => {
    const job = { provider: 'manual', sourcePlatform: 'linkedin' } as const;
    expect(isPostOnlyJob({ ...job, externalId: `post:activity:${id}` })).toBe(true);
    expect(isPostOnlyJob({ ...job, externalId: '4123456789' })).toBe(false);
  });

  it('asks for a link only when neither the ad nor the post was given', () => {
    const data = new FormData();
    data.set('profileId', '11111111-1111-4111-8111-111111111111');
    data.set('title', 'Front-end');
    data.set('companyName', 'Acme');
    data.set('description', 'Texto da publicação com tamanho suficiente.');
    const errors = () => parseManualJobFormData(data).error?.flatten().fieldErrors as object;
    expect(errors()).toHaveProperty('url');
    data.set('postUrl', 'https://example.test/x');
    expect(errors()).toHaveProperty('postUrl');
    data.set('postUrl', `https://www.linkedin.com/posts/a-activity-${id}-x`);
    expect(parseManualJobFormData(data).data).toMatchObject({ postOnly: true });
  });
});

describe('LinkedIn search shortcuts', () => {
  it('builds native search links from the profile, encoded and limited', () => {
    const searches = linkedInSearches({
      desiredRoles: ['Front-end & React', ' ', 'Front-end & React', 'A', 'B', 'C', 'D'],
      locations: ['São Paulo'],
      acceptedWorkModels: ['remote'],
    });
    expect(searches.map((search) => search.role)).toEqual(['Front-end & React', 'A', 'B', 'C']);
    const posts = new URL(searches[0].posts);
    expect([posts.host, posts.pathname]).toEqual(['www.linkedin.com', '/search/results/content/']);
    expect(posts.searchParams.get('keywords')).toBe('vaga Front-end & React');
    const jobs = new URL(searches[0].jobs);
    expect(jobs.searchParams.get('location')).toBe('São Paulo');
    expect(jobs.searchParams.get('f_WT')).toBe('2');
  });
});

describe('collected job identity', () => {
  it('recognizes Greenhouse and InHire ads and nothing else', () => {
    const uuid = '0f8fad5b-d9cb-469f-a165-70867728950e';
    expect(collectedJobIdentity('https://job-boards.greenhouse.io/vtex/jobs/5252367004')).toEqual({
      provider: 'greenhouse',
      externalId: '5252367004',
    });
    expect(collectedJobIdentity(`https://olist.inhire.app/vagas/${uuid}/dev`)).toEqual({
      provider: 'inhire',
      externalId: uuid,
    });
    expect(collectedJobIdentity('https://acme.example.test/jobs/5252367004')).toBeNull();
  });
});
