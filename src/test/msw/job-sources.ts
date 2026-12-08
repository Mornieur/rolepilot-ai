import { http, HttpResponse, type HttpResponseResolver } from 'msw/http';

/** Fixtures and handlers for the public job-source APIs (Greenhouse, InHire). */

export const GREENHOUSE_JOBS_URL = 'https://boards-api.greenhouse.io/v1/boards/:board/jobs';
export const INHIRE_PAGES_URL = 'https://api.inhire.app/job-posts/public/pages';

export const greenhouseJob = (id: number, extra: Record<string, unknown> = {}) => ({
  id,
  title: `Engineer ${id}`,
  absolute_url: `https://boards.greenhouse.io/example/jobs/${id}`,
  location: { name: 'Remote - Brazil' },
  updated_at: '2026-11-26T10:00:00-03:00',
  content: '&lt;p&gt;React &amp;amp; TypeScript&lt;/p&gt;',
  ...extra,
});

export const greenhouseBoard = (resolver: HttpResponseResolver) =>
  http.get(GREENHOUSE_JOBS_URL, resolver);

// Shapes observed on 2026-12-07 from GET /job-posts/public/pages and /pages/:jobId.
export const inhireListed = (jobId: string, extra: Record<string, unknown> = {}) => ({
  careerPageIds: ['default'],
  jobId,
  careerPageId: 'default',
  displayName: `Role ${jobId}`,
  status: 'published',
  workplaceType: 'Remote',
  location: 'São Paulo, SP, BR',
  ...extra,
});
export const inhireDetail = (jobId: string, extra: Record<string, unknown> = {}) => ({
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

export const inhireCareerPage = (resolver: HttpResponseResolver) =>
  http.get(INHIRE_PAGES_URL, resolver);
export const inhireJobPage = (resolver: HttpResponseResolver<{ jobId: string }>) =>
  http.get(`${INHIRE_PAGES_URL}/:jobId`, resolver);

/** A board whose job pages all resolve from the listed ids. */
export function inhireBoard(jobs: Record<string, unknown>[], details = inhireDetail) {
  return [
    inhireCareerPage(() => HttpResponse.json({ tenantName: 'Acme', jobsPage: jobs })),
    inhireJobPage(({ params }) => HttpResponse.json(details(String(params.jobId)))),
  ];
}

export const malformedJson = () =>
  new HttpResponse('<html>not json</html>', {
    status: 200,
    headers: { 'content-type': 'text/html' },
  });
