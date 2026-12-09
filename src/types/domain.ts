export const workModels = ['remote', 'hybrid', 'on-site'] as const;
export type WorkModel = (typeof workModels)[number];

// 'staff' is Staff/Principal; Tech Lead, Manager and Head/Director are separate levels.
export const seniorities = ['junior', 'mid', 'senior', 'staff', 'lead', 'manager', 'head'] as const;
export type Seniority = (typeof seniorities)[number];

/** 'any': any remote job; 'brazil': a remote job must not be restricted to another country. */
export const remoteScopes = ['any', 'brazil'] as const;
export type RemoteScope = (typeof remoteScopes)[number];

/** Matching settings stored per profile; these defaults keep the behaviour before Phase 2. */
export const matchingDefaults = {
  seniorityBlocking: false,
  remoteScope: 'any' as RemoteScope,
  requiredCoveragePercent: 50,
};

export const recommendations = ['recommended', 'consider', 'skipped'] as const;
export type Recommendation = (typeof recommendations)[number];

export const jobSourceProviders = ['greenhouse', 'inhire', 'lever'] as const;
export type JobSourceProvider = (typeof jobSourceProviders)[number];

export const companyPriorities = ['normal', 'high'] as const;
export type CompanyPriority = (typeof companyPriorities)[number];

export type CandidateProfile = {
  id: string;
  name: string;
  desiredRoles: string[];
  acceptedSeniorities: Seniority[];
  requiredSkills: string[];
  preferredSkills: string[];
  excludedSkills: string[];
  acceptedWorkModels: WorkModel[];
  locations: string[];
  /** Discard jobs whose title shows a seniority not accepted. Unknown seniority never discards. */
  seniorityBlocking?: boolean;
  remoteScope?: RemoteScope;
  /** Minimum share (0–100) of the required skills a job must mention. */
  requiredCoveragePercent?: number;
};

export type TargetCompany = {
  id: string;
  name: string;
  provider: JobSourceProvider;
  boardIdentifier: string;
  careersUrl?: string;
  enabled: boolean;
  priority: CompanyPriority;
  createdAt: string;
  updatedAt: string;
};

export const manualJobPlatforms = ['linkedin', 'indeed', 'other'] as const;
export type ManualJobPlatform = (typeof manualJobPlatforms)[number];
export type PersistedJobProvider = 'greenhouse' | 'inhire' | 'manual';

export type PersistedJob = {
  id: string;
  provider: PersistedJobProvider;
  /** Set for collected jobs; null for manual jobs, which carry their own company name. */
  targetCompanyId: string | null;
  /** Company name entered by the person for a manual job; null for collected jobs. */
  companyName?: string | null;
  /** Profile that owns a manual job; null means a shared, collected job. */
  ownerProfileId?: string | null;
  sourcePlatform?: ManualJobPlatform | null;
  externalId: string;
  title: string;
  location: string | null;
  descriptionText: string | null;
  originalUrl: string;
  sourceUpdatedAt: string | null;
  language: string | null;
  departments: string[];
  offices: string[];
  firstSeenAt: string;
  lastSeenAt: string;
  createdAt: string;
  updatedAt: string;
  isActive?: boolean;
  missingSuccessfulRuns?: number;
  closedAt?: string | null;
};
export const jobUserStatuses = ['new', 'saved', 'ignored', 'applied', 'rejected'] as const;
export type JobUserStatus = (typeof jobUserStatuses)[number];

export type Job = {
  id: string;
  externalId: string;
  source: string;
  title: string;
  company: string;
  location: string;
  workModel: WorkModel;
  seniority: Seniority;
  description: string;
  originalUrl: string | null;
  publishedAt: string;
  collectedAt: string;
};

export type JobMatch = {
  score: number;
  recommendation: Recommendation;
  confidence: number;
  strengths: string[];
  gaps: string[];
  blockingReasons: string[];
  summary: string;
};

export type JobAnalysis = JobMatch & {
  profileId: CandidateProfile['id'];
  jobId: Job['id'];
};
