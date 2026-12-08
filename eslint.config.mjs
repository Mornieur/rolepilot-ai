import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Playwright fixtures receive a `use` callback that is not React's `use` hook.
  { files: ['e2e/**'], rules: { 'react-hooks/rules-of-hooks': 'off' } },
  // Hand-styled links drift and often lose the focus indicator; use TextLink instead
  // (docs/architecture/FEITOZA_UI_INTEGRATION.md). Scoped to migrated flows; widen it as flows migrate.
  {
    files: ['src/app/inbox/**/*.tsx', 'src/features/opportunity-inbox/**/*.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='className'] Literal[value=/text-sky-700.*underline/]",
          message:
            'Use TextLink or ExternalTextLink from @/components/text-link instead of styling links by hand.',
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    '.next/**',
    'out/**',
    'build/**',
    '.worktrees/**',
    'test-results/**',
    'playwright-report/**',
    'next-env.d.ts',
  ]),
]);

export default eslintConfig;
