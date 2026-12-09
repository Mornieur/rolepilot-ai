import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { designTokens, designTokensCss, tailwindThemeCss } from './design-tokens';

const squash = (css: string) => css.replace(/\s+/g, '').toLowerCase();

type Rgb = [number, number, number];
const parse = (value: string): { rgb: Rgb; alpha: number } => {
  const rgba = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(value);
  if (rgba) return { rgb: [+rgba[1], +rgba[2], +rgba[3]], alpha: +rgba[4] };
  const hex = value.replace('#', '');
  return { rgb: [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb, alpha: 1 };
};
/** A translucent token as painted over an opaque one. */
const over = (top: string, bottom: string): Rgb => {
  const a = parse(top);
  const b = parse(bottom).rgb;
  return a.rgb.map((c, i) => c * a.alpha + b[i] * (1 - a.alpha)) as Rgb;
};
const luminance = (rgb: Rgb) => {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const themes = ['light', 'dark'] as const;
const value = (name: string, theme: (typeof themes)[number]) => {
  const token = designTokens.find((t) => t.name === name);
  if (!token) throw new Error(`unknown token ${name}`);
  return token[theme];
};
/** Contrast of `fg` on `bg`; `base` is what a translucent `bg` is painted over. */
const contrast = (fg: string, bg: string, theme: (typeof themes)[number], base = 'surface') => {
  const background = over(value(bg, theme), value(base, theme));
  const foreground =
    parse(value(fg, theme)).alpha < 1
      ? over(value(fg, theme), value(bg, theme))
      : parse(value(fg, theme)).rgb;
  return ratio(foreground, background);
};

describe('design tokens', () => {
  it('keeps globals.css in sync with the token source', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');
    const start = '/* BEGIN design-tokens */';
    const block = css.slice(
      css.indexOf(start) + start.length,
      css.indexOf('/* END design-tokens */'),
    );
    expect(squash(block)).toBe(squash(`${designTokensCss()}\n${tailwindThemeCss()}`));
  });

  it('keeps the approved palette values', () => {
    const approved: Record<string, [string, string]> = {
      canvas: ['#0B1018', '#F4F7FA'],
      chrome: ['#0F172A', '#FFFFFF'],
      surface: ['#151E2E', '#FFFFFF'],
      line: ['#2A3649', '#D4DEE8'],
      fg: ['#F1F5F9', '#0F172A'],
      'fg-muted': ['#A8B6C9', '#475569'],
      primary: ['#22D3EE', '#0E7490'],
      'primary-hover': ['#67E8F9', '#155E75'],
      'on-primary': ['#0B1018', '#FFFFFF'],
    };
    for (const [name, [dark, light]] of Object.entries(approved)) {
      expect(value(name, 'dark'), name).toBe(dark);
      expect(value(name, 'light'), name).toBe(light);
    }
  });

  for (const theme of themes)
    describe(`${theme} theme contrast (WCAG 2.2 AA)`, () => {
      it('text: 4.5:1 on every background it sits on', () => {
        for (const fg of ['fg', 'fg-muted', 'fg-subtle', 'link'])
          for (const bg of ['canvas', 'chrome', 'surface', 'surface-sunken'])
            expect(contrast(fg, bg, theme), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
        for (const fg of ['danger-fg', 'success-fg', 'warning-fg']) {
          expect(contrast(fg, 'surface', theme), `${fg} on surface`).toBeGreaterThanOrEqual(4.5);
          const subtle = fg.replace('-fg', '-subtle');
          expect(contrast(fg, subtle, theme), `${fg} on ${subtle}`).toBeGreaterThanOrEqual(4.5);
        }
      });

      it('text on filled actions and feedback: 4.5:1 at rest, hover and pressed', () => {
        for (const fill of ['primary', 'primary-hover', 'primary-pressed'])
          expect(contrast('on-primary', fill, theme), fill).toBeGreaterThanOrEqual(4.5);
        for (const kind of ['success', 'warning', 'danger', 'info'])
          expect(contrast(`on-${kind}`, kind, theme), kind).toBeGreaterThanOrEqual(4.5);
      });

      it('active menu item: text 4.5:1 and icon 3:1 on its highlight over the menu', () => {
        expect(contrast('fg', 'primary-subtle', theme, 'chrome')).toBeGreaterThanOrEqual(4.5);
        expect(contrast('primary', 'primary-subtle', theme, 'chrome')).toBeGreaterThanOrEqual(3);
      });

      it('focus ring and control outlines: 3:1 against the surfaces around them', () => {
        for (const bg of ['canvas', 'chrome', 'surface', 'surface-sunken']) {
          expect(contrast('focus', bg, theme), `focus on ${bg}`).toBeGreaterThanOrEqual(3);
          expect(contrast('line-strong', bg, theme), `outline on ${bg}`).toBeGreaterThanOrEqual(3);
        }
        expect(contrast('primary', 'surface', theme), 'primary fill edge').toBeGreaterThanOrEqual(
          3,
        );
      });
    });
});
