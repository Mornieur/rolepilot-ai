import { colorRoles, typography } from '@feitoza-ui/core';

/**
 * FeitozaUI 0.3 ships light and dark color roles, but its components always emit the dark values
 * as literal colors. RolePilot themes every FeitozaUI component in one place: a styled-components
 * stylis plugin rewrites each dark role value into `var(--fz-…, <dark value>)`, and each --fz-*
 * variable is an alias of a RolePilot design token (src/lib/design-tokens.ts), the single source
 * of colour shared with the Tailwind classes. feitoza-theme.test.ts keeps globals.css in sync.
 */

export type ThemeToken = { name: string; token: string };

type Roles = Record<string, Record<string, string>>;

// The plugin only sees literal values, so roles sharing a dark value share one variable. Where
// they collide, the role listed here names the variable. In FeitozaUI 0.3 the collisions are:
// surface.raised = action.secondary, surface.floating = action.secondaryHover (the pressed
// secondary button), surface.overlay = accent.brandText (unused by its components),
// focus.ring = selection.text = action.primary, focus.shadow = border.accent,
// action.primaryText = text.inverse and action.secondaryText = text.primary.
const preferred = new Set(['action.secondary', 'action.secondaryHover', 'accent.brandText']);

/** FeitozaUI variable → RolePilot design token. Every FeitozaUI dark value must be listed. */
export const feitozaAliases: Record<string, string> = {
  '--fz-background-canvas': 'canvas',
  '--fz-background-subtle': 'surface-sunken',
  '--fz-surface-default': 'surface',
  '--fz-action-secondary': 'secondary',
  '--fz-action-secondary-hover': 'secondary-hover',
  '--fz-accent-brand-text': 'on-primary',
  '--fz-text-primary': 'fg',
  '--fz-text-secondary': 'fg-muted',
  '--fz-text-muted': 'fg-subtle',
  '--fz-text-inverse': 'on-primary',
  '--fz-border-subtle': 'line-subtle',
  '--fz-border-default': 'line',
  '--fz-border-strong': 'line-strong',
  // Also the focus halo (focus.shadow has the same dark value).
  '--fz-border-accent': 'focus-halo',
  // Also the focus ring and the selected text (same dark value).
  '--fz-action-primary': 'primary',
  '--fz-action-primary-hover': 'primary-hover',
  // The approved identity has one brand colour: the coral accent becomes the primary cyan.
  '--fz-accent-brand': 'primary',
  '--fz-accent-brand-hover': 'primary-hover',
  '--fz-accent-subtle': 'primary-subtle',
  '--fz-selection-background': 'primary-subtle',
  '--fz-selection-border': 'primary-line',
  '--fz-feedback-success': 'success',
  '--fz-feedback-success-text': 'on-success',
  '--fz-feedback-warning': 'warning',
  '--fz-feedback-warning-text': 'on-warning',
  '--fz-feedback-danger': 'danger',
  '--fz-feedback-danger-text': 'on-danger',
  '--fz-feedback-info': 'info',
  '--fz-feedback-info-text': 'on-info',
};

const kebab = (value: string) => value.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** Uppercase hex and whitespace-free rgba(), so values compare regardless of formatting. */
const normalize = (value: string) => value.replace(/\s+/g, '').toUpperCase();

/** One variable per distinct dark value, keyed by that value. */
const tokensByDarkValue = (() => {
  const dark = colorRoles.dark as unknown as Roles;
  const tokens = new Map<string, ThemeToken>();
  for (const [group, roles] of Object.entries(dark))
    for (const [role, value] of Object.entries(roles)) {
      const path = `${group}.${role}`;
      const key = normalize(value);
      if (tokens.has(key) && !preferred.has(path)) continue;
      const name = `--fz-${kebab(group)}-${kebab(role)}`;
      tokens.set(key, { name, token: feitozaAliases[name] });
    }
  return tokens;
})();

export const themeTokens: ThemeToken[] = [...tokensByDarkValue.values()];

const colorPattern = /#[0-9a-fA-F]{6}\b|rgba\([^)]*\)/g;

/** Replaces every FeitozaUI dark role value in a CSS value with its theme variable. */
export function themeCssValue(value: string): string {
  // Idempotent: a value already themed is left as is.
  if (value.includes('var(--fz-')) return value;
  return value.replace(colorPattern, (color) => {
    const token = tokensByDarkValue.get(normalize(color));
    return token ? `var(${token.name}, ${color})` : color;
  });
}

// FeitozaUI names Inter, Outfit, Space Grotesk and JetBrains Mono, which RolePilot does not load.
// Every role uses the app's Geist Sans, labels and badges included. Its `code` and `data` roles
// share one family string, so CSS cannot tell them apart: the app sets `font-mono` itself where it
// shows IDs and technical data.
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
  if (element.type === 'decl') element.value = themeFontValue(themeCssValue(element.value));
}
// styled-components requires a stable plugin name; it is part of every generated class hash.
Object.defineProperty(feitozaThemePlugin, 'name', { value: 'rolepilot-feitoza-theme' });

/** The --fz-* aliases of globals.css: one block, since the design tokens carry both themes. */
export function themeVariablesCss(): string {
  return [':root {', ...themeTokens.map((t) => `  ${t.name}: var(--rp-${t.token});`), '}'].join(
    '\n',
  );
}
