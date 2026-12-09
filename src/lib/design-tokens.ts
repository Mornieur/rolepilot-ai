/**
 * RolePilot design tokens: the single source of colour for the app's Tailwind classes and for
 * every FeitozaUI component (through the --fz-* aliases in feitoza-theme.ts).
 *
 * The first nine values are the approved Phase 3 palette (see docs/design/DESIGN_SYSTEM_DECISIONS.md).
 * The others are derived from it to cover states the palette does not name; each one records why.
 * src/lib/design-tokens.test.ts measures the WCAG contrast of the pairs the interface relies on.
 */
export type DesignToken = { name: string; light: string; dark: string; note: string };

export const designTokens: DesignToken[] = [
  // Approved palette.
  { name: 'canvas', dark: '#0B1018', light: '#F4F7FA', note: 'Fundo da página.' },
  { name: 'chrome', dark: '#0F172A', light: '#FFFFFF', note: 'Menu e cabeçalho.' },
  { name: 'surface', dark: '#151E2E', light: '#FFFFFF', note: 'Cartões e painéis.' },
  { name: 'line', dark: '#2A3649', light: '#D4DEE8', note: 'Borda decorativa de cartões.' },
  { name: 'fg', dark: '#F1F5F9', light: '#0F172A', note: 'Texto principal.' },
  { name: 'fg-muted', dark: '#A8B6C9', light: '#475569', note: 'Texto secundário.' },
  { name: 'primary', dark: '#22D3EE', light: '#0E7490', note: 'Ação primária, link e foco.' },
  { name: 'primary-hover', dark: '#67E8F9', light: '#155E75', note: 'Hover da ação primária.' },
  { name: 'on-primary', dark: '#0B1018', light: '#FFFFFF', note: 'Texto sobre a ação primária.' },

  // The RP monogram keeps the approved brand colours in both themes (src/app/icon.svg).
  { name: 'brand', dark: '#22D3EE', light: '#22D3EE', note: 'Fundo do monograma RP.' },
  { name: 'on-brand', dark: '#0F172A', light: '#0F172A', note: 'Letras do monograma RP.' },

  // Derived states.
  {
    name: 'primary-pressed',
    dark: '#06B6D4',
    light: '#164E63',
    note: 'Pressionado: um passo além do hover na mesma família de ciano.',
  },
  {
    name: 'primary-subtle',
    dark: 'rgba(34, 211, 238, 0.12)',
    light: '#DDF6FA',
    note: 'Fundo do item de menu ativo e da seleção, como na prancha.',
  },
  {
    name: 'primary-line',
    dark: 'rgba(34, 211, 238, 0.5)',
    light: 'rgba(14, 116, 144, 0.45)',
    note: 'Borda de destaque (seleção, aviso informativo).',
  },
  {
    name: 'link',
    dark: '#22D3EE',
    light: '#0E7490',
    note: 'Igual à ação primária: substitui os azuis avulsos dos links.',
  },
  {
    name: 'focus',
    dark: '#67E8F9',
    light: '#0E7490',
    note: 'Anel de foco: 3:1 ou mais contra fundo, menu e cartão nos dois temas.',
  },
  {
    name: 'focus-halo',
    dark: 'rgba(34, 211, 238, 0.35)',
    light: 'rgba(14, 116, 144, 0.25)',
    note: 'Halo externo do foco nos campos do FeitozaUI; complementa o anel, não o substitui.',
  },
  {
    name: 'fg-subtle',
    dark: '#8B9AB0',
    light: '#5B6779',
    note: 'Ajuda e placeholder: mais discreto que o secundário, ainda 4.5:1 no cartão e no fundo.',
  },
  {
    name: 'line-strong',
    dark: '#6B7C94',
    light: '#7A8BA0',
    note: 'Contorno de campos e botões secundários: a borda aprovada fica abaixo de 3:1 (WCAG 1.4.11).',
  },
  {
    name: 'line-subtle',
    dark: '#1F2A3C',
    light: '#E5EBF1',
    note: 'Divisórias internas, mais leves que a borda do cartão.',
  },
  {
    name: 'surface-sunken',
    dark: '#1B2536',
    light: '#EDF2F7',
    note: 'Áreas rebaixadas, hover de botões discretos e skeletons.',
  },
  {
    name: 'secondary',
    dark: '#151E2E',
    light: '#FFFFFF',
    note: 'Botão secundário: contornado sobre o cartão, como "Salvar" na prancha.',
  },
  {
    name: 'secondary-hover',
    dark: '#1B2536',
    light: '#EDF2F7',
    note: 'Hover e pressionado do botão secundário.',
  },
  { name: 'scrim', dark: '#05080D', light: '#0F172A', note: 'Fundo atrás da gaveta do menu.' },

  // Feedback: the previous accessible values, now behind tokens. Light success and info are one
  // step darker: FeitozaUI badges paint them on a 9% tint of themselves, where 4.5:1 needs it.
  { name: 'success', dark: '#10B981', light: '#116B3A', note: 'Preenchimento de sucesso.' },
  { name: 'on-success', dark: '#03200F', light: '#FFFFFF', note: 'Texto sobre sucesso.' },
  { name: 'success-fg', dark: '#6EE7B7', light: '#116B3A', note: 'Texto de sucesso.' },
  {
    name: 'success-subtle',
    dark: 'rgba(16, 185, 129, 0.12)',
    light: '#E7F6EE',
    note: 'Fundo de sucesso.',
  },
  { name: 'warning', dark: '#F59E0B', light: '#8A5B00', note: 'Preenchimento de atenção.' },
  { name: 'on-warning', dark: '#1A0F00', light: '#FFFFFF', note: 'Texto sobre atenção.' },
  { name: 'warning-fg', dark: '#FCD34D', light: '#8A5B00', note: 'Texto de atenção.' },
  {
    name: 'warning-subtle',
    dark: 'rgba(245, 158, 11, 0.12)',
    light: '#FDF3DC',
    note: 'Fundo de atenção.',
  },
  { name: 'warning-line', dark: '#B7791F', light: '#B7791F', note: 'Borda de atenção.' },
  { name: 'danger', dark: '#EF4444', light: '#B42318', note: 'Preenchimento de erro.' },
  { name: 'on-danger', dark: '#1A0202', light: '#FFFFFF', note: 'Texto sobre erro.' },
  { name: 'danger-fg', dark: '#FCA5A5', light: '#B42318', note: 'Texto de erro.' },
  {
    name: 'danger-subtle',
    dark: 'rgba(239, 68, 68, 0.12)',
    light: '#FDECEA',
    note: 'Fundo de erro.',
  },
  {
    name: 'danger-line',
    dark: 'rgba(239, 68, 68, 0.5)',
    light: '#F1A9A2',
    note: 'Borda de erro.',
  },
  { name: 'info', dark: '#818CF8', light: '#0B6680', note: 'Preenchimento informativo.' },
  { name: 'on-info', dark: '#07081A', light: '#FFFFFF', note: 'Texto sobre informativo.' },
];

const variable = (token: DesignToken) => `--rp-${token.name}`;

/** Light on :root, dark for the saved dark theme or, without a choice, the dark system. */
export function designTokensCss(): string {
  const block = (selector: string, pick: 'light' | 'dark', indent = '') =>
    [
      `${indent}${selector} {`,
      ...designTokens.map((t) => `${indent}  ${variable(t)}: ${t[pick]};`),
      `${indent}}`,
    ].join('\n');
  return [
    block(':root', 'light'),
    block(":root[data-theme='dark']", 'dark'),
    `@media (prefers-color-scheme: dark) {\n${block(':root:not([data-theme])', 'dark', '  ')}\n}`,
  ].join('\n\n');
}

/** Tailwind colours: `bg-surface`, `text-fg-muted`, `ring-focus`… each one a token. */
export function tailwindThemeCss(): string {
  return [
    '@theme inline {',
    // No stock palette: a class like `text-sky-700` generates nothing, so colour comes from here.
    '  --color-*: initial;',
    '  --color-transparent: transparent;',
    '  --color-current: currentColor;',
    ...designTokens.map((t) => `  --color-${t.name}: var(${variable(t)});`),
    '}',
  ].join('\n');
}
