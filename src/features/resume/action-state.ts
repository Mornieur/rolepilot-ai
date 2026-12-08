export type ResumeActionState = {
  status: 'idle' | 'success' | 'error';
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  savedAt?: string;
  content?: string;
};
export const initialResumeActionState: ResumeActionState = { status: 'idle' };
