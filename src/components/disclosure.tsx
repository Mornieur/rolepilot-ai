import type { ReactNode } from 'react';

/**
 * A titled block that starts closed, for detail the person opens when needed. Native details, so it
 * works without JavaScript and the browser's find-in-page opens it.
 */
export function Disclosure({
  title,
  hint,
  children,
  id,
  headingLevel: Heading = 'h3',
  defaultOpen = false,
}: {
  title: string;
  /** What is inside, in a few words, visible while closed. */
  hint?: string;
  children: ReactNode;
  id?: string;
  headingLevel?: 'h2' | 'h3' | 'h4';
  /** Keep it constant while mounted: changing it would override what the person did. */
  defaultOpen?: boolean;
}) {
  return (
    <details
      id={id}
      open={defaultOpen}
      className="group mt-4 scroll-mt-20 rounded-md border border-line bg-surface"
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-md px-5 py-3 transition-colors duration-150 hover:bg-surface-sunken focus-ring [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <Heading className="break-words font-semibold">{title}</Heading>
          {hint && <span className="mt-0.5 block text-sm text-fg-muted">{hint}</span>}
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-5 w-5 shrink-0 text-fg-subtle transition-transform duration-150 group-open:rotate-180"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      <div className="border-t border-line px-5 pt-1 pb-5">{children}</div>
    </details>
  );
}
