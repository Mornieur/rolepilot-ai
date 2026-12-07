import { describe, expect, it } from 'vitest';

import { normalizeBoardIdentifier } from './board-identifier';

describe('normalizeBoardIdentifier', () => {
  it.each([
    ['greenhouse', 'VTEX', 'vtex'],
    ['greenhouse', 'https://job-boards.greenhouse.io/vtex', 'vtex'],
    ['greenhouse', 'https://boards.greenhouse.io/brex/jobs/123', 'brex'],
    ['greenhouse', 'https://boards.greenhouse.io/embed/job_board?for=stripe', 'stripe'],
    ['greenhouse', 'https://boards-api.greenhouse.io/v1/boards/gympass/jobs', 'gympass'],
    ['inhire', 'olist', 'olist'],
    ['inhire', 'https://Olist.inhire.app/vagas/abc', 'olist'],
    ['lever', 'https://jobs.lever.co/acme/123', 'acme'],
  ] as const)('%s %s → %s', (provider, raw, expected) => {
    expect(normalizeBoardIdentifier(provider, raw)).toBe(expected);
  });

  it.each([
    ['greenhouse', 'https://example.com/vtex'],
    ['greenhouse', 'vtex board'],
    ['inhire', 'https://api.inhire.app/job-posts/public/pages'],
    ['inhire', 'https://olist.inhire.app.evil.com'],
    ['inhire', 'acme_corp'],
    ['inhire', '-acme'],
    ['lever', 'https://lever.co/acme'],
    ['greenhouse', ''],
  ] as const)('rejects %s %s', (provider, raw) => {
    expect(normalizeBoardIdentifier(provider, raw)).toBeNull();
  });
});
