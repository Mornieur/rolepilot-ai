import { colorRoles } from '@feitoza-ui/core';

/**
 * FeitozaUI 0.3 ships light and dark color roles, but its components always emit the dark values
 * as literal colors. RolePilot themes every FeitozaUI component in one place: a styled-components
 * stylis plugin rewrites each dark role value into `var(--fz-…, <dark value>)`, and globals.css
 * defines those variables for both themes (kept in sync with the tokens by feitoza-theme.test.ts).
 */

export type ThemeToken = { name: string; dark: string; light: string };

type Roles = Record<string, Record<string, string>>;

// The plugin only sees literal values, so roles sharing a dark value share one variable. Where
// they collide, the role listed here wins: a secondary button must look like a button on a light
// surface, and text on the brand color must stay dark. The losers are harmless in FeitozaUI 0.3:
// surface.overlay is unused by its components and surface.floating only paints the pressed
// secondary button (light: #CBD5E1); surface.raised becomes #E8EDF4 instead of #F8FAFC.
const preferred = new Set(['action.secondary', 'action.secondaryHover', 'accent.brandText']);

// WCAG AA adjustments of FeitozaUI values:
// - muted text (helpers, placeholders): dark 3.92:1 on the dark Surface, light 4.34:1 on the canvas;
// - light primary hover: white text on #0284C7 is 4.09:1, so hover darkens to sky-800 instead.
const accessible: Record<string, { dark?: string; light?: string }> = {
  'text.muted': { dark: '#8B98AD', light: '#556275' },
  'action.primaryHover': { light: '#075985' },
};

const kebab = (value: string) => value.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** Uppercase hex and whitespace-free rgba(), so values compare regardless of formatting. */
const normalize = (value: string) => value.replace(/\s+/g, '').toUpperCase();

/** One token per distinct dark value, keyed by that value. */
const tokensByDarkValue = (() => {
  const dark = colorRoles.dark as unknown as Roles;
  const light = colorRoles.light as unknown as Roles;
  const tokens = new Map<string, ThemeToken>();
  for (const [group, roles] of Object.entries(dark))
    for (const [role, value] of Object.entries(roles)) {
      const path = `${group}.${role}`;
      const key = normalize(value);
      if (tokens.has(key) && !preferred.has(path)) continue;
      tokens.set(key, {
        name: `--fz-${kebab(group)}-${kebab(role)}`,
        dark: accessible[path]?.dark ?? value,
        light: accessible[path]?.light ?? light[group][role],
      });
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

type StylisElement = { type: string; value: string };

/** stylis v4 middleware: rewrites declarations, before styled-components serializes them. */
export function feitozaThemePlugin(element: StylisElement) {
  if (element.type === 'decl') element.value = themeCssValue(element.value);
}
// styled-components requires a stable plugin name; it is part of every generated class hash.
Object.defineProperty(feitozaThemePlugin, 'name', { value: 'rolepilot-feitoza-theme' });

/** The variable blocks of globals.css: light on :root, dark for the dark theme or system. */
export function themeVariablesCss(): string {
  const block = (selector: string, pick: 'light' | 'dark', indent = '') =>
    [
      `${indent}${selector} {`,
      ...themeTokens.map((t) => `${indent}  ${t.name}: ${t[pick]};`),
      `${indent}}`,
    ].join('\n');
  return [
    block(':root', 'light'),
    block(":root[data-theme='dark']", 'dark'),
    `@media (prefers-color-scheme: dark) {\n${block(':root:not([data-theme])', 'dark', '  ')}\n}`,
  ].join('\n\n');
}
