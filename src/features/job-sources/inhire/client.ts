import 'server-only';

import type { TargetCompany } from '@/types/domain';

import { InhireError } from '@/features/job-sources/inhire/errors';
import { INHIRE_PUBLIC_PAGES_URL, mapInhireJob } from '@/features/job-sources/inhire/mapper';
import {
  inhireCareerPageSchema,
  inhireJobDetailSchema,
  inhireListedJobSchema,
  inhireTenantSchema,
  type InhireListedJob,
} from '@/features/job-sources/inhire/schemas';
import type { ExternalJobPreview, SourcePreviewResult } from '@/features/job-sources/types';

/** Upper bound of jobs read per tenant in one run; larger boards are reported incomplete. */
export const INHIRE_MAX_JOBS = 150;
const DETAIL_CONCURRENCY = 4;
const TIMEOUT_MS = 10_000;

export function inhireTenant(boardIdentifier: string) {
  const parsed = inhireTenantSchema.safeParse(boardIdentifier);
  if (!parsed.success) throw new InhireError('invalid-board');
  return parsed.data;
}

async function getJson(url: string, tenant: string): Promise<{ status: number; body: unknown }> {
  let response: Response;
  try {
    response = await fetch(url, {
      cache: 'no-store',
      redirect: 'error',
      headers: { 'X-Tenant': tenant, Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    if (
      error instanceof DOMException &&
      (error.name === 'TimeoutError' || error.name === 'AbortError')
    )
      throw new InhireError('timeout');
    throw new InhireError('unavailable');
  }
  if (!response.ok) return { status: response.status, body: null };
  try {
    return { status: response.status, body: await response.json() };
  } catch {
    throw new InhireError('invalid-response');
  }
}

async function mapWithLimit<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>) {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

/**
 * Reads the tenant's default public career page (documented as public, no token) and then each
 * published job page for its description. Any unreadable job makes the result incomplete, so
 * the collection never treats it as a confirmed absence.
 */
export async function fetchInhireJobs(company: TargetCompany): Promise<SourcePreviewResult> {
  const tenant = inhireTenant(company.boardIdentifier);
  const list = await getJson(INHIRE_PUBLIC_PAGES_URL, tenant);
  if (list.status === 404) throw new InhireError('not-found');
  if (list.status !== 200) throw new InhireError('unavailable');
  const page = inhireCareerPageSchema.safeParse(list.body);
  if (!page.success) throw new InhireError('invalid-response');

  const listed = page.data.jobsPage.map((item) => inhireListedJobSchema.safeParse(item));
  const published: InhireListedJob[] = [];
  let skippedJobs = 0;
  for (const item of listed) {
    if (!item.success) skippedJobs += 1;
    else if (!item.data.status || item.data.status === 'published') published.push(item.data);
  }
  const unique = [...new Map(published.map((job) => [job.jobId, job])).values()];
  const selected = unique.slice(0, INHIRE_MAX_JOBS);
  const truncated = unique.length > selected.length;

  const details = await mapWithLimit(selected, DETAIL_CONCURRENCY, async (job) => {
    try {
      const detail = await getJson(
        `${INHIRE_PUBLIC_PAGES_URL}/${encodeURIComponent(job.jobId)}`,
        tenant,
      );
      if (detail.status !== 200) return null;
      const parsed = inhireJobDetailSchema.safeParse(detail.body);
      return parsed.success && parsed.data.jobId === job.jobId ? parsed.data : null;
    } catch {
      return null;
    }
  });
  const jobs: ExternalJobPreview[] = [];
  for (const detail of details) {
    if (detail) jobs.push(mapInhireJob(detail, tenant, company));
    else skippedJobs += 1;
  }
  return {
    jobs,
    total: unique.length,
    skippedJobs,
    complete: skippedJobs === 0 && !truncated,
  };
}
