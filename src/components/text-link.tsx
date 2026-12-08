import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';

/**
 * Inline text link. FeitozaUI 0.3.0 has no link component, so the app owns this one.
 * Colors come from the FeitozaUI theme tokens (src/app/globals.css), so it follows the light and
 * dark themes, and the focus indicator is always visible for keyboard users.
 * Guide: docs/architecture/FEITOZA_UI_INTEGRATION.md.
 */
export const textLinkClassName =
  'rounded-sm font-medium text-(--fz-action-primary) underline underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--fz-action-primary)';

function withBase(className?: string) {
  return className ? `${textLinkClassName} ${className}` : textLinkClassName;
}

/** In-app navigation. */
export function TextLink({ className, ...props }: ComponentProps<typeof Link>) {
  return <Link className={withBase(className)} {...props} />;
}

/** A link that leaves RolePilot: opens in a new tab and says so to screen readers. */
export function ExternalTextLink({
  className,
  children,
  ...props
}: Omit<ComponentProps<'a'>, 'target' | 'rel'> & { href: string; children: ReactNode }) {
  return (
    <a className={withBase(className)} target="_blank" rel="noreferrer" {...props}>
      {children} <span className="sr-only">(abre em nova aba)</span>
    </a>
  );
}
