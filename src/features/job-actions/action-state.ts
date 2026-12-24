export type JobStatusActionState = {
  /**
   * confirm: undoing `applied` would leave an application in Candidaturas; nothing changed yet,
   * the person must confirm (`confirmed=1`) after reading what happens to it.
   */
  status: 'idle' | 'success' | 'error' | 'confirm';
  current?: string;
  message?: string;
  /** With `confirm`: the application's current stage. */
  applicationStage?: string;
};

export const initialJobStatusActionState: JobStatusActionState = { status: 'idle' };
