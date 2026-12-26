import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { colorVariables, typography } from '@feitoza-ui/core/tokens';
import { describe, expect, it } from 'vitest';

import { designTokens } from './design-tokens';
import {
  feitozaAliases,
  feitozaThemePlugin,
  themeFontValue,
  themeVariablesCss,
} from './feitoza-theme';

// Whitespace and hex case are formatting (Prettier), not values.
const squash = (css: string) => css.replace(/\s+/g, '').toLowerCase();

const block = (css: string, marker: string) =>
  css.slice(
    css.indexOf(`/* BEGIN ${marker} */`) + `/* BEGIN ${marker} */`.length,
    css.indexOf(`/* END ${marker} */`),
  );

describe('FeitozaUI theme', () => {
  it('keeps the variables in globals.css in sync with the FeitozaUI aliases', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');
    expect(squash(block(css, 'feitoza-theme'))).toBe(squash(themeVariablesCss()));
  });

  it('themes every colour variable FeitozaUI exposes, and no unknown one', () => {
    expect(Object.keys(feitozaAliases).sort()).toEqual(Object.keys(colorVariables.dark).sort());
  });

  it('points every FeitozaUI colour variable at an existing design token', () => {
    const names = new Set(designTokens.map((token) => token.name));
    for (const [name, token] of Object.entries(feitozaAliases))
      expect(names.has(token), `${name} → ${token}`).toBe(true);
  });

  it('uses the app font for every FeitozaUI text role', () => {
    const roles = typography.roles;
    expect(themeFontValue(`font-family:${roles.interface};`)).toBe('font-family:var(--font-sans);');
    expect(themeFontValue(`font-family:${roles.heading};`)).toBe('font-family:var(--font-sans);');
    // Labels and badges use the data role: they read as interface text. `code` has the same
    // family string, so it follows; the app sets font-mono itself for IDs and technical data.
    expect(themeFontValue(`font-family:${roles.data};`)).toBe('font-family:var(--font-sans);');
    expect(themeFontValue(`font-family:${roles.code}`)).toBe('font-family:var(--font-sans);');
    expect(themeFontValue('font-family:Georgia,serif;')).toBe('font-family:Georgia,serif;');
    expect(themeFontValue('font-size:14px;')).toBe('font-size:14px;');
  });

  it('only rewrites declarations', () => {
    const font = { type: 'decl', value: `font-family:${typography.roles.interface};` };
    const color = { type: 'decl', value: 'color:var(--fz-text-primary, #DDE4F0);' };
    const rule = { type: 'rule', value: '.a' };
    for (const element of [font, color, rule]) feitozaThemePlugin(element);
    expect(font.value).toBe('font-family:var(--font-sans);');
    expect(color.value).toBe('color:var(--fz-text-primary, #DDE4F0);');
    expect(rule.value).toBe('.a');
  });
});
