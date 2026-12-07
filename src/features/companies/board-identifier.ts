import type { JobSourceProvider } from '@/types/domain';

const slug = /^[a-z0-9_-]+$/;
const tenant = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

function asUrl(value: string) {
  if (!/^https?:\/\//i.test(value)) return null;
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

/**
 * Accepts either the bare board identifier or the public board URL that people copy from the
 * browser, and returns the normalized identifier (or null when it cannot be trusted).
 */
export function normalizeBoardIdentifier(provider: JobSourceProvider, raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  const url = asUrl(value);
  let candidate = value.toLowerCase();
  if (url) {
    const host = url.hostname.toLowerCase();
    const segments = url.pathname.split('/').filter(Boolean);
    if (provider === 'greenhouse') {
      if (host === 'boards-api.greenhouse.io' && segments[0] === 'v1' && segments[1] === 'boards')
        candidate = segments[2] ?? '';
      else if (host === 'boards.greenhouse.io' || host === 'job-boards.greenhouse.io')
        candidate =
          segments[0] === 'embed' ? (url.searchParams.get('for') ?? '') : (segments[0] ?? '');
      else return null;
    } else if (provider === 'inhire') {
      const match = host.match(/^([a-z0-9-]+)\.inhire\.app$/);
      if (!match || match[1] === 'api' || match[1] === 'www') return null;
      candidate = match[1];
    } else {
      if (host !== 'jobs.lever.co') return null;
      candidate = segments[0] ?? '';
    }
    candidate = candidate.toLowerCase();
  }
  if (provider === 'inhire') return tenant.test(candidate) ? candidate : null;
  return candidate.length <= 120 && slug.test(candidate) ? candidate : null;
}
