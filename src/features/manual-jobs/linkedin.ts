import type { CandidateProfile, PersistedJob } from '@/types/domain';

/** A post announces a job but is not the ad: nobody can tell from it whether the job is open. */
export type LinkedInPost = { id: string; url: string };

const POST_PREFIX = 'post:';
const REFERENCE_LABEL = 'Publicação de referência no LinkedIn: ';
const REFERENCE =
  /\n*Publicação de referência no LinkedIn: (https:\/\/www\.linkedin\.com\/feed\/update\/urn:li:(?:activity|share|ugcPost):\d+\/)\s*$/;

/**
 * Identifies a LinkedIn post from the link the person copied. Nothing is fetched: the id is read
 * from the address (`/posts/…-activity-<id>-…` or `/feed/update/urn:li:activity:<id>/`).
 */
export function parseLinkedInPostUrl(raw: string): LinkedInPost | null {
  const value = raw.trim();
  if (value.length > 2000) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) return null;
  if (host !== 'linkedin.com' && !host.endsWith('.linkedin.com')) return null;
  let path = url.pathname;
  try {
    path = decodeURIComponent(path);
  } catch {
    return null;
  }
  const match =
    /^\/feed\/update\/urn:li:(activity|share|ugcPost):(\d{10,20})\/?$/.exec(path) ??
    /^\/posts\/[^/]*-(activity|share|ugcPost)-(\d{10,20})(?:-[\w-]*)?\/?$/.exec(path);
  if (!match) return null;
  const id = `${match[1]}:${match[2]}`;
  return { id, url: `https://www.linkedin.com/feed/update/urn:li:${id}/` };
}

export const postExternalId = (post: LinkedInPost) => `${POST_PREFIX}${post.id}`;

/** True when the only thing known about the job is a LinkedIn post. */
export function isPostOnlyJob(
  job: Pick<PersistedJob, 'provider' | 'externalId'> & { sourcePlatform?: string | null },
) {
  return (
    job.provider === 'manual' &&
    job.sourcePlatform === 'linkedin' &&
    job.externalId.startsWith(POST_PREFIX)
  );
}

/** The post is kept as the last line of the description, next to the text it came with. */
export function withPostReference(description: string, post: LinkedInPost | null) {
  const text = description.replace(REFERENCE, '').trim();
  return post ? `${text}\n\n${REFERENCE_LABEL}${post.url}` : description;
}
export function postReferenceUrl(description: string | null) {
  return description ? (REFERENCE.exec(description)?.[1] ?? null) : null;
}

export type LinkedInSearch = { role: string; posts: string; jobs: string };
const MAX_ROLES = 4;

/** Links to LinkedIn's own search for a profile's roles. RolePilot never reads the results. */
export function linkedInSearches(
  profile: Pick<CandidateProfile, 'desiredRoles' | 'locations' | 'acceptedWorkModels'>,
): LinkedInSearch[] {
  const roles = [...new Set(profile.desiredRoles.map((role) => role.trim()).filter(Boolean))];
  const location = profile.locations.find((place) => place.trim())?.trim();
  const onlyRemote =
    profile.acceptedWorkModels.length === 1 && profile.acceptedWorkModels[0] === 'remote';
  return roles.slice(0, MAX_ROLES).map((role) => {
    const posts = new URL('https://www.linkedin.com/search/results/content/');
    posts.searchParams.set('keywords', `vaga ${role}`);
    posts.searchParams.set('datePosted', '"past-week"');
    posts.searchParams.set('sortBy', '"date_posted"');
    const jobs = new URL('https://www.linkedin.com/jobs/search/');
    jobs.searchParams.set('keywords', role);
    if (location) jobs.searchParams.set('location', location);
    if (onlyRemote) jobs.searchParams.set('f_WT', '2');
    jobs.searchParams.set('f_TPR', 'r604800');
    return { role, posts: posts.toString(), jobs: jobs.toString() };
  });
}
