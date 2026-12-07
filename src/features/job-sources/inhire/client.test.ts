import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import type { TargetCompany } from '@/types/domain';
import { InhireError } from './errors';
import { fetchInhireJobs, INHIRE_MAX_JOBS } from './client';

const company: TargetCompany = {
  id: 'company-1',
  name: 'Acme',
  provider: 'inhire',
  boardIdentifier: 'acme',
  enabled: true,
  priority: 'normal',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

// Shapes observed on 2026-12-07 from GET /job-posts/public/pages and /pages/:jobId.
const listed = (jobId: string, extra: Record<string, unknown> = {}) => ({
  careerPageIds: ['default'],
  jobId,
  careerPageId: 'default',
  displayName: `Role ${jobId}`,
  status: 'published',
  workplaceType: 'Remote',
  location: 'São Paulo, SP, BR',
  ...extra,
});
const detail = (jobId: string, extra: Record<string, unknown> = {}) => ({
  tenantName: 'Acme',
  status: 'published',
  jobId,
  displayName: `Role ${jobId}`,
  description: '<p><strong>Sobre</strong></p><p>React &amp; TypeScript</p>',
  workplaceType: 'Remote',
  location: 'São Paulo, SP, BR',
  locationComplement: '',
  createdAt: '2026-11-25T22:00:17.679Z',
  updatedAt: '2026-11-26T10:00:00.000Z',
  publishedAt: '2026-11-25T22:00:17.679Z',
  ...extra,
});
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const fetchMock = vi.fn();

function route(routes: Record<string, () => Response | Promise<Response>>) {
  fetchMock.mockImplementation(async (url: string) => {
    const path = new URL(url).pathname;
    const handler = routes[path];
    if (!handler) throw new Error(`unexpected ${path}`);
    return handler();
  });
}

describe('fetchInhireJobs', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('reads the public career page and each job page with the tenant header on the fixed host', async () => {
    route({
      '/job-posts/public/pages': () => json({ tenantName: 'Acme', jobsPage: [listed('job-a')] }),
      '/job-posts/public/pages/job-a': () => json(detail('job-a')),
    });

    const result = await fetchInhireJobs(company);

    expect(result).toEqual({
      total: 1,
      skippedJobs: 0,
      complete: true,
      jobs: [
        {
          externalId: 'job-a',
          provider: 'inhire',
          companyId: 'company-1',
          companyName: 'Acme',
          title: 'Role job-a',
          location: 'São Paulo, SP, BR',
          descriptionText: 'Sobre\n\nReact & TypeScript',
          originalUrl: 'https://acme.inhire.app/vagas/job-a',
          sourceUpdatedAt: '2026-11-26T10:00:00.000Z',
          language: null,
          departments: [],
          offices: ['Remote'],
        },
      ],
    });
    for (const [url, init] of fetchMock.mock.calls) {
      expect(new URL(url).host).toBe('api.inhire.app');
      expect(init).toMatchObject({ redirect: 'error', headers: { 'X-Tenant': 'acme' } });
    }
  });

  it('treats an empty published list as a complete result', async () => {
    route({ '/job-posts/public/pages': () => json({ tenantName: 'Acme', jobsPage: [] }) });
    await expect(fetchInhireJobs(company)).resolves.toEqual({
      jobs: [],
      total: 0,
      skippedJobs: 0,
      complete: true,
    });
  });

  it('marks the result incomplete when a job page cannot be read, so absence is not confirmed', async () => {
    route({
      '/job-posts/public/pages': () =>
        json({ jobsPage: [listed('job-a'), listed('job-b'), { jobId: 42 }] }),
      '/job-posts/public/pages/job-a': () => json(detail('job-a')),
      '/job-posts/public/pages/job-b': () => json({ message: 'Job page not found' }, 404),
    });

    const result = await fetchInhireJobs(company);

    expect(result.jobs.map((job) => job.externalId)).toEqual(['job-a']);
    expect(result).toMatchObject({ skippedJobs: 2, complete: false });
  });

  it('rejects a job page whose id does not match the listed job', async () => {
    route({
      '/job-posts/public/pages': () => json({ jobsPage: [listed('job-a')] }),
      '/job-posts/public/pages/job-a': () => json(detail('job-z')),
    });
    await expect(fetchInhireJobs(company)).resolves.toMatchObject({ jobs: [], complete: false });
  });

  it('skips unpublished jobs and duplicate ids without treating them as failures', async () => {
    route({
      '/job-posts/public/pages': () =>
        json({
          jobsPage: [listed('job-a'), listed('job-a'), listed('job-c', { status: 'closed' })],
        }),
      '/job-posts/public/pages/job-a': () => json(detail('job-a')),
    });
    await expect(fetchInhireJobs(company)).resolves.toMatchObject({
      total: 1,
      skippedJobs: 0,
      complete: true,
    });
  });

  it('reports a truncated board as incomplete', async () => {
    const ids = Array.from({ length: INHIRE_MAX_JOBS + 1 }, (_, index) => `job-${index}`);
    fetchMock.mockImplementation(async (url: string) => {
      const path = new URL(url).pathname;
      if (path === '/job-posts/public/pages')
        return json({ jobsPage: ids.map((id) => listed(id)) });
      return json(detail(path.split('/').pop()!));
    });
    const result = await fetchInhireJobs(company);
    expect(result.jobs).toHaveLength(INHIRE_MAX_JOBS);
    expect(result.complete).toBe(false);
  });

  it.each([
    [404, 'not-found'],
    [400, 'unavailable'],
    [500, 'unavailable'],
  ])('maps a %s career page response to %s', async (status, code) => {
    route({ '/job-posts/public/pages': () => json({ message: 'x' }, status) });
    await expect(fetchInhireJobs(company)).rejects.toMatchObject({ code });
  });

  it('rejects malformed JSON and unexpected shapes', async () => {
    route({ '/job-posts/public/pages': () => new Response('<html>', { status: 200 }) });
    await expect(fetchInhireJobs(company)).rejects.toMatchObject({ code: 'invalid-response' });
    route({ '/job-posts/public/pages': () => json({ jobs: [] }) });
    await expect(fetchInhireJobs(company)).rejects.toMatchObject({ code: 'invalid-response' });
  });

  it('maps timeouts and network failures', async () => {
    fetchMock.mockRejectedValueOnce(new DOMException('timeout', 'TimeoutError'));
    await expect(fetchInhireJobs(company)).rejects.toMatchObject({ code: 'timeout' });
    fetchMock.mockRejectedValueOnce(new TypeError('network'));
    await expect(fetchInhireJobs(company)).rejects.toMatchObject({ code: 'unavailable' });
  });

  it('refuses an invalid tenant before any request', async () => {
    await expect(
      fetchInhireJobs({ ...company, boardIdentifier: 'acme.evil.com' }),
    ).rejects.toBeInstanceOf(InhireError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
