export const collectedJobProviders = ['greenhouse', 'inhire'] as const;
export type CollectedJobProvider = (typeof collectedJobProviders)[number];

/** A job as published by an automated public source, before persistence. */
export type ExternalJobPreview = {
  externalId: string;
  provider: CollectedJobProvider;
  companyId: string;
  companyName: string;
  title: string;
  location: string | null;
  descriptionText: string | null;
  originalUrl: string;
  sourceUpdatedAt: string | null;
  language: string | null;
  departments: string[];
  offices: string[];
};

export type SourcePreviewResult = {
  jobs: ExternalJobPreview[];
  total: number;
  skippedJobs: number;
  /**
   * True only when every published job was read and mapped. An incomplete
   * result never confirms that a previously seen job is absent.
   */
  complete: boolean;
};
