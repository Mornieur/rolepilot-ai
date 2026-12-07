import type { JobSourceProvider } from '@/types/domain';
import { collectedJobProviders } from '@/features/job-sources/types';

export const providerLabels: Record<JobSourceProvider, string> = {
  greenhouse: 'Greenhouse',
  inhire: 'InHire',
  lever: 'Lever',
};

export function isCollectableProvider(
  provider: string,
): provider is (typeof collectedJobProviders)[number] {
  return (collectedJobProviders as readonly string[]).includes(provider);
}
