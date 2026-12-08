import type { StoredApplicationKit } from '@/features/application-kit/server/kits';

export type ApplicationKitActionState = {
  status: 'idle' | 'success' | 'error';
  message?: string;
  /** The kit generated (or found again for the same request) by this action. */
  kit?: StoredApplicationKit;
};
export const initialApplicationKitActionState: ApplicationKitActionState = { status: 'idle' };
