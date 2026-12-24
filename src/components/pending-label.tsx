import type { ReactNode } from 'react';

import { Spinner } from '@/components/feitoza-ui';

/**
 * Content of a control while its action runs: a spinner next to the text that says what is
 * happening. The spinner is decorative (the text carries the meaning) and stops under reduced
 * motion (globals.css), leaving a still ring beside the same text.
 */
export function PendingLabel({
  pending,
  pendingText,
  children,
}: {
  pending: boolean;
  pendingText: ReactNode;
  children: ReactNode;
}) {
  if (!pending) return <>{children}</>;
  return (
    <span className="inline-flex items-center gap-2">
      <Spinner decorative size="sm" tone="inherit" />
      <span>{pendingText}</span>
    </span>
  );
}
