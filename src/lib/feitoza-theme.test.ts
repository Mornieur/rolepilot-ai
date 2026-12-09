import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { colorRoles, typography } from '@feitoza-ui/core';
import { describe, expect, it } from 'vitest';

import { designTokens } from './design-tokens';
import {
  feitozaAliases,
  feitozaThemePlugin,
  themeCssValue,
  themeFontValue,
  themeTokens,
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

  it('points every FeitozaUI colour variable at an existing design token', () => {
    const names = new Set(designTokens.map((token) => token.name));
    for (const token of themeTokens) {
      expect(feitozaAliases[token.name], token.name).toBeDefined();
      expect(names.has(token.token), `${token.name} → ${token.token}`).toBe(true);
    }
  });

  it('gives the focus ring, the selected text and the primary action one variable', () => {
    // focus.ring and selection.text share action.primary's dark value in FeitozaUI 0.3.
    expect(colorRoles.dark.focus.ring).toBe(colorRoles.dark.action.primary);
    expect(themeCssValue(`outline:2px solid ${colorRoles.dark.focus.ring};`)).toBe(
      `outline:2px solid var(--fz-action-primary, ${colorRoles.dark.focus.ring});`,
    );
    expect(feitozaAliases['--fz-action-primary']).toBe('primary');
  });

  it('rewrites dark role values into theme variables and leaves other colors alone', () => {
    expect(themeCssValue(`background-color:${colorRoles.dark.surface.default};`)).toBe(
      `background-color:var(--fz-surface-default, ${colorRoles.dark.surface.default});`,
    );
    expect(themeCssValue('color-mix(in srgb, #10B981 9%, transparent)')).toBe(
      'color-mix(in srgb, var(--fz-feedback-success, #10B981) 9%, transparent)',
    );
    expect(themeCssValue('border:1px solid rgba(148,163,184,0.16)')).toContain(
      'var(--fz-border-default,',
    );
    expect(themeCssValue('color:#123456;')).toBe('color:#123456;');
    const once = themeCssValue(`color:${colorRoles.dark.text.primary};`);
    expect(themeCssValue(once)).toBe(once);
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
    const decl = { type: 'decl', value: `color:${colorRoles.dark.text.primary};` };
    const font = { type: 'decl', value: `font-family:${typography.roles.interface};` };
    const rule = { type: 'rule', value: '.a' };
    feitozaThemePlugin(decl);
    feitozaThemePlugin(font);
    feitozaThemePlugin(rule);
    expect(decl.value).toContain('var(--fz-text-primary');
    expect(font.value).toBe('font-family:var(--font-sans);');
    expect(rule.value).toBe('.a');
  });
});
