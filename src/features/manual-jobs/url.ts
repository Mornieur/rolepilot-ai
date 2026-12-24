import { parseLinkedInPostUrl, postExternalId } from '@/features/manual-jobs/linkedin';
import type { ManualJobPlatform } from '@/types/domain';

export type ParsedJobUrl = {
  platform: ManualJobPlatform;
  /** Stable identity used for deduplication within a profile. */
  externalId: string;
  /** Safe link stored and shown for the original job. */
  canonicalUrl: string;
};
export type JobUrlError = 'invalid-url' | 'missing-job-id';
export type JobUrlResult = { ok: true; value: ParsedJobUrl } | { ok: false; error: JobUrlError };

export const jobUrlErrorMessages: Record<JobUrlError, string> = {
  'invalid-url': 'Informe um link http(s) válido para a vaga.',
  'missing-job-id':
    'Este link não identifica uma vaga nem uma publicação. Use o link direto: linkedin.com/jobs/view/<número>, o link copiado da publicação ou um link do Indeed com jk=<código>.',
};

const trackingParameter = /^(utm_[a-z]+|gclid|fbclid|mc_[a-z]+|trk|trackingid|refid)$/i;
const linkedinId = /^\d{6,20}$/;
const indeedKey = /^[0-9a-f]{16}$/i;

function isHost(host: string, domain: string) {
  return host === domain || host.endsWith(`.${domain}`);
}

/**
 * Parses a job link pasted by the person. Nothing is fetched: LinkedIn and Indeed links must
 * carry the job id; any other http(s) page is accepted and identified by its cleaned URL.
 */
export function parseManualJobUrl(raw: string): JobUrlResult {
  const value = raw.trim();
  if (!value || value.length > 2000) return { ok: false, error: 'invalid-url' };
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, error: 'invalid-url' };
  }
  if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password)
    return { ok: false, error: 'invalid-url' };
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!host.includes('.')) return { ok: false, error: 'invalid-url' };

  if (isHost(host, 'linkedin.com') || host === 'lnkd.in') {
    const post = parseLinkedInPostUrl(value);
    if (post)
      return {
        ok: true,
        value: { platform: 'linkedin', externalId: postExternalId(post), canonicalUrl: post.url },
      };
    const fromPath = url.pathname.match(/^\/jobs\/view\/(?:[^/]*-)?(\d+)\/?$/)?.[1];
    const fromQuery = url.pathname.startsWith('/jobs')
      ? url.searchParams.get('currentJobId')
      : null;
    const id = [fromPath, fromQuery].find((candidate) => candidate && linkedinId.test(candidate));
    if (!id) return { ok: false, error: 'missing-job-id' };
    return {
      ok: true,
      value: {
        platform: 'linkedin',
        externalId: id,
        canonicalUrl: `https://www.linkedin.com/jobs/view/${id}/`,
      },
    };
  }

  if (isHost(host, 'indeed.com') || /(^|\.)indeed\.[a-z.]+$/.test(host)) {
    const key = [url.searchParams.get('jk'), url.searchParams.get('vjk')].find(
      (candidate) => candidate && indeedKey.test(candidate),
    );
    if (!key) return { ok: false, error: 'missing-job-id' };
    const canonicalHost = host === 'indeed.com' ? 'www.indeed.com' : host;
    const externalId = key.toLowerCase();
    return {
      ok: true,
      value: {
        platform: 'indeed',
        externalId,
        canonicalUrl: `https://${canonicalHost}/viewjob?jk=${externalId}`,
      },
    };
  }

  url.hash = '';
  url.hostname = host;
  for (const key of [...url.searchParams.keys()])
    if (trackingParameter.test(key)) url.searchParams.delete(key);
  const canonicalUrl = url.toString();
  return { ok: true, value: { platform: 'other', externalId: canonicalUrl, canonicalUrl } };
}

/**
 * The collected job a link points to, when it is an ad from a source RolePilot already reads:
 * a Greenhouse board or a company page embedding it (`gh_jid`), or an InHire page.
 */
export function collectedJobIdentity(
  canonicalUrl: string,
): { provider: 'greenhouse' | 'inhire'; externalId: string } | null {
  const url = new URL(canonicalUrl);
  const host = url.hostname;
  const greenhouseId =
    url.searchParams.get('gh_jid') ??
    (isHost(host, 'greenhouse.io') ? /\/jobs\/(\d+)\/?$/.exec(url.pathname)?.[1] : null);
  if (greenhouseId && /^\d{5,20}$/.test(greenhouseId))
    return { provider: 'greenhouse', externalId: greenhouseId };
  const inhireId = isHost(host, 'inhire.app')
    ? /^\/vagas\/([0-9a-f-]{36})(?:\/|$)/i.exec(url.pathname)?.[1]
    : null;
  return inhireId ? { provider: 'inhire', externalId: inhireId.toLowerCase() } : null;
}
