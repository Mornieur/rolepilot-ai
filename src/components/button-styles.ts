/**
 * Class strings for the few controls the app styles itself (FeitozaUI's Button covers the rest).
 * Every one has the same states on the design tokens: hover, visible focus (`focus-ring`, in
 * globals.css), pressed (`active:`), and disabled. Transitions stay at 150 ms and are removed
 * under prefers-reduced-motion by globals.css.
 */
const base =
  'transition-colors duration-150 focus-ring disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50';

/** Bordered, transparent: theme switch, Sair, Menu. */
export const outlineButton = `inline-flex min-h-10 items-center gap-2 rounded-lg border border-line-strong px-3 py-2 text-sm font-medium text-fg hover:bg-surface-sunken active:bg-secondary-hover ${base}`;

/** Icon-only, 40 px target: collapse, close, notifications. */
export const iconButton = `inline-grid size-10 shrink-0 place-items-center rounded-lg text-fg-muted hover:bg-surface-sunken hover:text-fg active:bg-secondary-hover ${base}`;

/** Filled primary action, for the rare app-styled one. */
export const primaryButton = `inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover active:bg-primary-pressed ${base}`;

const buttonLink = `inline-flex min-h-11 items-center justify-center gap-2 rounded-sm px-4 py-2 text-[15px] font-semibold ${base}`;

/** Links that lead to the next step, with the look of FeitozaUI's Button (it renders no link). */
export const primaryLink = `${buttonLink} bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-pressed`;
export const secondaryLink = `${buttonLink} border border-line bg-surface text-fg hover:bg-surface-sunken active:bg-secondary-hover`;

/** Inline text link; the pseudo-element makes the touch area taller than the text. */
export const textLink =
  "relative rounded-sm font-medium after:absolute after:-inset-x-1 after:-inset-y-1.5 after:content-[''] text-link underline underline-offset-4 transition-colors duration-150 hover:text-primary-hover focus-ring";
