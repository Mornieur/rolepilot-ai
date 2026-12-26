import { colorVariables, typography } from '@feitoza-ui/core/tokens';

/**
 * FeitozaUI (0.4+) paints every colour as `var(--fz-…, <dark value>)`. RolePilot themes it by
 * defining those variables in globals.css, each one an alias of a RolePilot design token
 * (src/lib/design-tokens.ts), the single source of colour shared with the Tailwind classes. The
 * tokens carry both themes, so one block is enough. feitoza-theme.test.ts keeps it in sync and
 * fails when a new FeitozaUI version adds a colour role without an alias here.
 */
export const feitozaAliases: Record<keyof typeof colorVariables.dark, string> = {
  '--fz-background-canvas': 'canvas',
  '--fz-background-subtle': 'surface-sunken',
  '--fz-surface-default': 'surface',
  '--fz-surface-raised': 'surface',
  '--fz-surface-floating': 'secondary-hover',
  '--fz-surface-overlay': 'surface',
  '--fz-text-primary': 'fg',
  '--fz-text-secondary': 'fg-muted',
  '--fz-text-muted': 'fg-subtle',
  '--fz-text-inverse': 'on-primary',
  '--fz-border-subtle': 'line-subtle',
  '--fz-border-default': 'line',
  '--fz-border-strong': 'line-strong',
  '--fz-border-control': 'line-strong',
  '--fz-border-accent': 'primary-line',
  '--fz-action-primary': 'primary',
  '--fz-action-primary-hover': 'primary-hover',
  '--fz-action-primary-text': 'on-primary',
  '--fz-action-secondary': 'secondary',
  '--fz-action-secondary-hover': 'secondary-hover',
  '--fz-action-secondary-text': 'fg',
  // The approved identity has one brand colour: the coral accent becomes the primary cyan.
  '--fz-accent-brand': 'primary',
  '--fz-accent-brand-hover': 'primary-hover',
  '--fz-accent-brand-text': 'on-primary',
  '--fz-accent-subtle': 'primary-subtle',
  '--fz-focus-ring': 'focus',
  '--fz-focus-shadow': 'focus-halo',
  '--fz-selection-background': 'primary-subtle',
  '--fz-selection-border': 'primary-line',
  '--fz-selection-text': 'primary',
  '--fz-feedback-success': 'success',
  '--fz-feedback-success-text': 'on-success',
  '--fz-feedback-warning': 'warning',
  '--fz-feedback-warning-text': 'on-warning',
  '--fz-feedback-danger': 'danger',
  '--fz-feedback-danger-text': 'on-danger',
  '--fz-feedback-info': 'info',
  '--fz-feedback-info-text': 'on-info',
};

const normalize = (value: string) => value.replace(/\s+/g, '').toUpperCase();

// FeitozaUI names Inter, Outfit, Space Grotesk and JetBrains Mono, which RolePilot does not load,
// and has no variable for fonts. Every role uses the app's Geist Sans, labels and badges included.
// Its `code` and `data` roles share one family string, so CSS cannot tell them apart: the app sets
// `font-mono` itself where it shows IDs and technical data.
const fontFamilies = new Set(
  Object.values(typography.roles as Record<string, string>).map(normalize),
);

/** Points FeitozaUI's font roles at the app font. */
export function themeFontValue(value: string): string {
  const match = /^font-family:(.*?);?$/.exec(value);
  return match && fontFamilies.has(normalize(match[1])) ? 'font-family:var(--font-sans);' : value;
}

type StylisElement = { type: string; value: string };

/** stylis v4 middleware: rewrites declarations, before styled-components serializes them. */
export function feitozaThemePlugin(element: StylisElement) {
  if (element.type === 'decl') element.value = themeFontValue(element.value);
}
// styled-components requires a stable plugin name; it is part of every generated class hash.
Object.defineProperty(feitozaThemePlugin, 'name', { value: 'rolepilot-feitoza-theme' });

/** The --fz-* aliases of globals.css. */
export function themeVariablesCss(): string {
  return [
    ':root {',
    ...Object.entries(feitozaAliases).map(([name, token]) => `  ${name}: var(--rp-${token});`),
    '}',
  ].join('\n');
}
