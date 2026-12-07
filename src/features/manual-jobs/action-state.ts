export type ManualJobActionState = {
  status: 'idle' | 'success' | 'error';
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  jobId?: string;
  profileId?: string;
  outcome?: 'created' | 'updated';
};
export const initialManualJobActionState: ManualJobActionState = { status: 'idle' };
