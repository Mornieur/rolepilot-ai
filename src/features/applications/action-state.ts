import type { ApplicationEvent, ApplicationStage } from '@/features/applications/types';

/** Result of changing or undoing a stage. On success and on conflict it carries the stored state. */
export type ApplicationStageActionState = {
  status: 'idle' | 'success' | 'error';
  message?: string;
  stage?: ApplicationStage;
  events?: ApplicationEvent[];
  canUndo?: boolean;
};

export const initialApplicationStageActionState: ApplicationStageActionState = { status: 'idle' };

export type ApplicationNotesActionState = {
  status: 'idle' | 'success' | 'error';
  message?: string;
  notes?: string;
};

export const initialApplicationNotesActionState: ApplicationNotesActionState = { status: 'idle' };
