// E4: application tracking. A tracked application starts when a profile marks a job as `applied`
// (a triage decision); its stage then follows the hiring process. The triage decision `rejected`
// ("Não tenho interesse") is the person's own choice and is unrelated to the stage `rejected`
// (the company declined).

export const applicationStages = [
  'applied',
  'interview',
  'offer',
  'rejected',
  'withdrawn',
] as const;
export type ApplicationStage = (typeof applicationStages)[number];

export const applicationStageLabels: Record<ApplicationStage, string> = {
  applied: 'Candidatada',
  interview: 'Entrevista',
  offer: 'Proposta',
  rejected: 'Recusada',
  withdrawn: 'Desistência',
};

export const applicationStageHints: Partial<Record<ApplicationStage, string>> = {
  rejected: 'A empresa recusou.',
  withdrawn: 'Você desistiu.',
};

export const isApplicationStage = (value: unknown): value is ApplicationStage =>
  typeof value === 'string' && (applicationStages as readonly string[]).includes(value);

/** Notes live in `job_user_statuses.notes`, shared with the triage decision. */
export const APPLICATION_NOTES_MAX = 2000;

/**
 * created: the `applied` decision opened the application (date known).
 * imported: an `applied` decision older than E4, brought in by the migration (date unknown).
 * change: a manual stage change. correction: "Desfazer última mudança" reverted one change.
 */
export type ApplicationEventKind = 'created' | 'imported' | 'change' | 'correction';

export type ApplicationEvent = {
  id: string;
  kind: ApplicationEventKind;
  fromStage: ApplicationStage | null;
  toStage: ApplicationStage;
  createdAt: string;
};

export type TrackedApplication = {
  id: string;
  profileId: string;
  jobId: string;
  stage: ApplicationStage;
  /** When the person marked the job as applied; null for applications imported from before E4. */
  appliedAt: string | null;
  /** Latest event time, used for ordering and "última mudança". */
  lastChangedAt: string;
  notes: string;
  /** True when at least one `change` event has not been reverted yet. */
  canUndo: boolean;
  hasKit: boolean;
  /**
   * The triage decision is no longer `applied` ("Desfazer marcação de candidatura"): the
   * application and its history stay, and the card says so.
   */
  decisionUndone: boolean;
  job: {
    title: string;
    companyName: string | null;
    originalUrl: string | null;
    /** Collected jobs close after repeated absences; the application stays accessible. */
    isActive: boolean;
  };
  /** Oldest first. */
  events: ApplicationEvent[];
};
