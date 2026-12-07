import type { TargetCompany } from '@/types/domain';

import { greenhouseHtmlToText } from '@/features/job-sources/greenhouse/description';
import type { ExternalJobPreview } from '@/features/job-sources/types';
import type { InhireJobDetail } from '@/features/job-sources/inhire/schemas';

export const INHIRE_PUBLIC_PAGES_URL = 'https://api.inhire.app/job-posts/public/pages';

/** Public job page on the tenant's career site. */
export function inhireJobUrl(tenant: string, jobId: string) {
  return `https://${tenant}.inhire.app/vagas/${encodeURIComponent(jobId)}`;
}

const blank = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

export function mapInhireJob(
  detail: InhireJobDetail,
  tenant: string,
  company: TargetCompany,
): ExternalJobPreview {
  const location = [blank(detail.location), blank(detail.locationComplement)]
    .filter(Boolean)
    .join(' · ');
  const workplace = blank(detail.workplaceType);
  return {
    externalId: detail.jobId,
    provider: 'inhire',
    companyId: company.id,
    companyName: company.name,
    title: detail.displayName.trim(),
    location: location || null,
    descriptionText: greenhouseHtmlToText(detail.description),
    originalUrl: inhireJobUrl(tenant, detail.jobId),
    sourceUpdatedAt:
      blank(detail.updatedAt) ?? blank(detail.lastPublishedAt) ?? blank(detail.publishedAt),
    language: null,
    departments: [],
    // InHire exposes the work arrangement (Remote, Hybrid, On-site) separately; the matcher
    // reads work-model signals from offices.
    offices: workplace ? [workplace] : [],
  };
}
