// @vitest-environment node
import { HttpResponse } from 'msw/http';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import {
  inhireBoard,
  inhireCareerPage,
  inhireDetail,
  inhireJobPage,
  inhireListed,
  malformedJson,
} from '@/test/msw/job-sources';
import { server, installMockNetwork } from '@/test/msw/server';
import type { TargetCompany } from '@/types/domain';
import { fetchInhireJobs, INHIRE_MAX_JOBS } from './client';
import { InhireError } from './errors';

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

installMockNetwork();

describe('fetchInhireJobs', () => {
  it('reads the career page and each job page with the tenant header on the fixed host', async () => {
    const requests: Request[] = [];
    server.events.on('request:start', ({ request }) => requests.push(request.clone()));
    server.use(...inhireBoard([inhireListed('job-a')]));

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
    expect(requests).toHaveLength(2);
    for (const request of requests) {
      expect(new URL(request.url).host).toBe('api.inhire.app');
      expect(request.headers.get('X-Tenant')).toBe('acme');
    }
    server.events.removeAllListeners();
  });

  it('treats a valid empty board as a complete result, which may confirm absence', async () => {
    server.use(inhireCareerPage(() => HttpResponse.json({ tenantName: 'Acme', jobsPage: [] })));
    await expect(fetchInhireJobs(company)).resolves.toEqual({
      jobs: [],
      total: 0,
      skippedJobs: 0,
      complete: true,
    });
  });

  it('marks the result incomplete when a job page cannot be read, so absence is not confirmed', async () => {
    server.use(
      inhireCareerPage(() =>
        HttpResponse.json({
          jobsPage: [inhireListed('job-a'), inhireListed('job-b'), { jobId: 42 }],
        }),
      ),
      inhireJobPage(({ params }) =>
        params.jobId === 'job-a'
          ? HttpResponse.json(inhireDetail('job-a'))
          : HttpResponse.json({ message: 'Job page not found' }, { status: 404 }),
      ),
    );
    const result = await fetchInhireJobs(company);
    expect(result.jobs.map((job) => job.externalId)).toEqual(['job-a']);
    expect(result).toMatchObject({ skippedJobs: 2, complete: false });
  });

  it('marks the result incomplete when a job page is malformed or fails at the network', async () => {
    server.use(
      inhireCareerPage(() =>
        HttpResponse.json({ jobsPage: [inhireListed('job-a'), inhireListed('job-b')] }),
      ),
      inhireJobPage(({ params }) =>
        params.jobId === 'job-a' ? malformedJson() : HttpResponse.error(),
      ),
    );
    await expect(fetchInhireJobs(company)).resolves.toMatchObject({
      jobs: [],
      skippedJobs: 2,
      complete: false,
    });
  });

  it('rejects a job page whose id does not match the listed job', async () => {
    server.use(...inhireBoard([inhireListed('job-a')], () => inhireDetail('job-z')));
    await expect(fetchInhireJobs(company)).resolves.toMatchObject({ jobs: [], complete: false });
  });

  it('skips unpublished jobs and duplicate ids without treating them as failures', async () => {
    server.use(
      ...inhireBoard([
        inhireListed('job-a'),
        inhireListed('job-a'),
        inhireListed('job-c', { status: 'closed' }),
      ]),
    );
    await expect(fetchInhireJobs(company)).resolves.toMatchObject({
      total: 1,
      skippedJobs: 0,
      complete: true,
    });
  });

  it('reports a truncated board as incomplete', async () => {
    const ids = Array.from({ length: INHIRE_MAX_JOBS + 1 }, (_, index) => `job-${index}`);
    server.use(...inhireBoard(ids.map((id) => inhireListed(id))));
    const result = await fetchInhireJobs(company);
    expect(result.jobs).toHaveLength(INHIRE_MAX_JOBS);
    expect(result.complete).toBe(false);
  });

  it.each([
    [404, 'not-found'],
    [400, 'unavailable'],
    [500, 'unavailable'],
  ])(
    'fails the collection on a %s career page instead of reporting no jobs',
    async (status, code) => {
      server.use(inhireCareerPage(() => HttpResponse.json({ message: 'x' }, { status })));
      await expect(fetchInhireJobs(company)).rejects.toMatchObject({ code });
    },
  );

  it('fails on malformed JSON, unexpected shapes and network errors', async () => {
    server.use(inhireCareerPage(malformedJson));
    await expect(fetchInhireJobs(company)).rejects.toMatchObject({ code: 'invalid-response' });
    server.use(inhireCareerPage(() => HttpResponse.json({ jobs: [] })));
    await expect(fetchInhireJobs(company)).rejects.toMatchObject({ code: 'invalid-response' });
    server.use(inhireCareerPage(() => HttpResponse.error()));
    await expect(fetchInhireJobs(company)).rejects.toMatchObject({ code: 'unavailable' });
  });

  it('maps a timeout', async () => {
    // AbortSignal.timeout cannot be driven by fake timers; simulate the rejection it produces.
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(
      new DOMException('timeout', 'TimeoutError'),
    );
    await expect(fetchInhireJobs(company)).rejects.toMatchObject({ code: 'timeout' });
    vi.restoreAllMocks();
  });

  it('refuses an invalid tenant before any request', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    await expect(
      fetchInhireJobs({ ...company, boardIdentifier: 'acme.evil.com' }),
    ).rejects.toBeInstanceOf(InhireError);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});
