import { manualJobPlatforms, type ManualJobPlatform, type PersistedJob } from '@/types/domain';
import { greenhouseHtmlToText } from '@/features/job-sources/greenhouse/description';
import type { ExternalJobPreview } from '@/features/job-sources/types';
import type { PersistedJobRow } from '@/features/profiles/types/database';

const arrays = (value: string[] | null) => value ?? [];
const isManualPlatform = (value: unknown): value is ManualJobPlatform =>
  typeof value === 'string' && (manualJobPlatforms as readonly string[]).includes(value);

/** Jobs collected before the cleaning was complete are still stored with HTML; the rest skip it. */
const collectedText = (text: string | null) =>
  text && /[<&]/.test(text) ? greenhouseHtmlToText(text) : text;

export function toPersistedJob(row: PersistedJobRow): PersistedJob {
  const provider = row.provider;
  if (provider !== 'greenhouse' && provider !== 'inhire' && provider !== 'manual')
    throw new Error('Invalid persisted job row.');
  const manual = provider === 'manual';
  if (
    manual
      ? !row.owner_profile_id || !isManualPlatform(row.source_platform)
      : !row.target_company_id
  )
    throw new Error('Invalid persisted job row.');
  return {
    id: row.id,
    provider,
    targetCompanyId: manual ? null : row.target_company_id,
    companyName: row.company_name ?? null,
    ownerProfileId: manual ? (row.owner_profile_id ?? null) : null,
    sourcePlatform: manual && isManualPlatform(row.source_platform) ? row.source_platform : null,
    externalId: row.external_id,
    title: row.title,
    location: row.location,
    descriptionText: manual ? row.description_text : collectedText(row.description_text),
    originalUrl: row.original_url,
    sourceUpdatedAt: row.source_updated_at,
    language: row.language,
    departments: arrays(row.departments),
    offices: arrays(row.offices),
    firstSeenAt: row.first_seen_at,
    lastSeenAt: row.last_seen_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isActive: row.is_active ?? true,
    missingSuccessfulRuns: row.missing_successful_runs ?? 0,
    closedAt: row.closed_at ?? null,
  };
}

export function previewToJobFields(preview: ExternalJobPreview) {
  return {
    provider: preview.provider,
    target_company_id: preview.companyId,
    external_id: preview.externalId,
    title: preview.title,
    location: preview.location,
    description_text: preview.descriptionText,
    original_url: preview.originalUrl,
    source_updated_at: preview.sourceUpdatedAt,
    language: preview.language,
    departments: preview.departments,
    offices: preview.offices,
  };
}

/** Company label for a job: its manual company name or the collected company's name. */
export function jobCompanyName(
  job: Pick<PersistedJob, 'companyName' | 'targetCompanyId'>,
  companyNames: ReadonlyMap<string, string>,
  fallback: string,
) {
  return (
    job.companyName ??
    (job.targetCompanyId ? companyNames.get(job.targetCompanyId) : undefined) ??
    fallback
  );
}

/** A shared (collected) job is visible to every profile; a manual job only to its owner profile. */
export function isJobVisibleToProfile(
  job: Pick<PersistedJob, 'ownerProfileId'>,
  profileId: string,
) {
  return !job.ownerProfileId || job.ownerProfileId === profileId;
}
