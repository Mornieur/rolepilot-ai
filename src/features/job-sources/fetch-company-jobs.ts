import 'server-only';

import type { TargetCompany } from '@/types/domain';

import { JobSourceError } from '@/features/job-sources/errors';
import { fetchGreenhouseJobs } from '@/features/job-sources/greenhouse/client';
import { fetchInhireJobs } from '@/features/job-sources/inhire/client';
import type { SourcePreviewResult } from '@/features/job-sources/types';

export { isCollectableProvider, providerLabels } from '@/features/job-sources/provider-labels';

export class UnsupportedJobSourceError extends JobSourceError {
  constructor() {
    super('unavailable', 'Este provedor ainda não tem coleta automática.');
  }
}

/** One entry point for automated public sources; the orchestration stays provider-neutral. */
export async function fetchCompanyJobs(company: TargetCompany): Promise<SourcePreviewResult> {
  switch (company.provider) {
    case 'greenhouse':
      return fetchGreenhouseJobs(company);
    case 'inhire':
      return fetchInhireJobs(company);
    default:
      throw new UnsupportedJobSourceError();
  }
}
