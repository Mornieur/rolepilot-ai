export type ProfileActionState = {
  status: 'idle' | 'success' | 'error';
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
};

export const initialProfileActionState: ProfileActionState = { status: 'idle' };

/** "Ver impacto": what the unsaved form would change, computed without saving anything. */
export type ProfileImpact = {
  /** Active jobs visible to the profile (collected jobs, plus its manual jobs when it exists). */
  activeJobs: number;
  /** Compatible with the saved profile; null for a profile that does not exist yet. */
  currentCompatible: number | null;
  draftCompatible: number;
  newlyCompatible: number;
  noLongerCompatible: number;
  /** Discards of the draft, each job once under its main reason. */
  discardReasons: Array<{ label: string; count: number }>;
};

export type ProfileImpactState = ProfileActionState & { impact?: ProfileImpact };

export const initialProfileImpactState: ProfileImpactState = { status: 'idle' };
