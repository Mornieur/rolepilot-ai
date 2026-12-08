import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { colorRoles } from '@feitoza-ui/core';
import { describe, expect, it } from 'vitest';

import { feitozaThemePlugin, themeCssValue, themeTokens, themeVariablesCss } from './feitoza-theme';

// Whitespace, hex case and trailing decimal zeros are formatting (Prettier), not values.
const squash = (css: string) =>
  css
    .replace(/\s+/g, '')
    .toLowerCase()
    .replace(/(\.\d*?[1-9])0+(?=\D)/g, '$1');

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const token = (name: string) => themeTokens.find((t) => t.name === name)!;

describe('FeitozaUI theme', () => {
  it('keeps the variables in globals.css in sync with the FeitozaUI tokens', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');
    const block = css.slice(
      css.indexOf('/* BEGIN feitoza-theme */') + '/* BEGIN feitoza-theme */'.length,
      css.indexOf('/* END feitoza-theme */'),
    );
    expect(squash(block)).toBe(squash(themeVariablesCss()));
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

  it('only rewrites declarations', () => {
    const decl = { type: 'decl', value: `color:${colorRoles.dark.text.primary};` };
    const rule = { type: 'rule', value: '.a' };
    feitozaThemePlugin(decl);
    feitozaThemePlugin(rule);
    expect(decl.value).toContain('var(--fz-text-primary');
    expect(rule.value).toBe('.a');
  });

  it('uses light surfaces with dark text in the light theme', () => {
    expect(token('--fz-surface-default').light).toBe(colorRoles.light.surface.default);
    expect(token('--fz-text-primary').light).toBe(colorRoles.light.text.primary);
    expect(token('--fz-action-secondary').light).toBe(colorRoles.light.action.secondary);
    expect(token('--fz-accent-brand-text').light).toBe(colorRoles.light.accent.brandText);
  });

  it('keeps helper text at WCAG AA (4.5:1) on surfaces and canvas in both themes', () => {
    const muted = token('--fz-text-muted');
    for (const surface of [colorRoles.dark.surface.default, colorRoles.dark.surface.raised])
      expect(contrast(muted.dark, surface)).toBeGreaterThanOrEqual(4.5);
    for (const surface of [colorRoles.light.surface.default, colorRoles.light.background.canvas])
      expect(contrast(muted.light, surface)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps primary button text at WCAG AA, at rest and on hover, in both themes', () => {
    for (const name of ['--fz-action-primary', '--fz-action-primary-hover']) {
      const fill = token(name);
      expect(contrast(colorRoles.light.action.primaryText, fill.light)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colorRoles.dark.action.primaryText, fill.dark)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
