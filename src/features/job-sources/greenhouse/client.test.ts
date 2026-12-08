// @vitest-environment node
import { HttpResponse } from 'msw/http';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { greenhouseBoard, greenhouseJob, malformedJson } from '@/test/msw/job-sources';
import { server, installMockNetwork } from '@/test/msw/server';
import type { TargetCompany } from '@/types/domain';
import { fetchGreenhouseJobs, greenhouseJobsUrl } from './client';
import { GreenhouseError } from './errors';

const company: TargetCompany = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Example',
  provider: 'greenhouse',
  boardIdentifier: 'Example_Board',
  enabled: true,
  priority: 'normal',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

installMockNetwork();

describe('Greenhouse client', () => {
  it('constructs an official HTTPS API URL and rejects unsafe board identifiers', () => {
    expect(greenhouseJobsUrl('Example_Board')).toBe(
      'https://boards-api.greenhouse.io/v1/boards/example_board/jobs?content=true',
    );
    expect(() => greenhouseJobsUrl('https://evil.test')).toThrow(GreenhouseError);
    expect(() => greenhouseJobsUrl('board/name')).toThrow(GreenhouseError);
  });

  it('maps a complete board and requests content for the normalized board', async () => {
    const requests: URL[] = [];
    server.use(
      greenhouseBoard(({ request }) => {
        requests.push(new URL(request.url));
        return HttpResponse.json({
          jobs: [greenhouseJob(1), greenhouseJob(2)],
          meta: { total: 2 },
        });
      }),
    );
    const result = await fetchGreenhouseJobs(company);
    expect(result).toMatchObject({ total: 2, skippedJobs: 0, complete: true });
    expect(result.jobs.map((job) => job.externalId)).toEqual(['1', '2']);
    expect(result.jobs[0]).toMatchObject({ provider: 'greenhouse', location: 'Remote - Brazil' });
    expect(requests[0].pathname).toBe('/v1/boards/example_board/jobs');
    expect(requests[0].searchParams.get('content')).toBe('true');
  });

  it('treats a valid empty board as a complete result, which may confirm absence', async () => {
    server.use(greenhouseBoard(() => HttpResponse.json({ jobs: [], meta: { total: 0 } })));
    await expect(fetchGreenhouseJobs(company)).resolves.toEqual({
      jobs: [],
      total: 0,
      skippedJobs: 0,
      complete: true,
    });
  });

  it('marks a listing with malformed jobs or a short page as incomplete', async () => {
    server.use(
      greenhouseBoard(() =>
        HttpResponse.json({ jobs: [greenhouseJob(1), { id: 2 }], meta: { total: 2 } }),
      ),
    );
    await expect(fetchGreenhouseJobs(company)).resolves.toMatchObject({
      skippedJobs: 1,
      complete: false,
    });

    server.use(
      greenhouseBoard(() => HttpResponse.json({ jobs: [greenhouseJob(1)], meta: { total: 5 } })),
    );
    await expect(fetchGreenhouseJobs(company)).resolves.toMatchObject({
      total: 5,
      complete: false,
    });
  });

  it.each([
    [404, 'not-found'],
    [503, 'unavailable'],
  ])('fails the collection on HTTP %s instead of reporting no jobs', async (status, code) => {
    server.use(greenhouseBoard(() => new HttpResponse(null, { status })));
    await expect(fetchGreenhouseJobs(company)).rejects.toMatchObject({ code });
  });

  it('fails on malformed JSON, unexpected shapes and network errors', async () => {
    server.use(greenhouseBoard(malformedJson));
    await expect(fetchGreenhouseJobs(company)).rejects.toMatchObject({ code: 'invalid-response' });
    server.use(greenhouseBoard(() => HttpResponse.json({ unexpected: true })));
    await expect(fetchGreenhouseJobs(company)).rejects.toMatchObject({ code: 'invalid-response' });
    server.use(greenhouseBoard(() => HttpResponse.error()));
    await expect(fetchGreenhouseJobs(company)).rejects.toMatchObject({ code: 'unavailable' });
  });

  it('maps a timeout', async () => {
    // AbortSignal.timeout cannot be driven by fake timers; simulate the rejection it produces.
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(
      new DOMException('Timed out', 'TimeoutError'),
    );
    await expect(fetchGreenhouseJobs(company)).rejects.toMatchObject({ code: 'timeout' });
    vi.restoreAllMocks();
  });
});
