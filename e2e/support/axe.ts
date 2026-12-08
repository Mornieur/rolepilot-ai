import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * A violation that predates the page under test and is tracked as separate work.
 * `target` is matched against the CSS selector followed by the element's HTML.
 */
export type KnownAxeIssue = { rule: string; target: RegExp; reason: string };

/**
 * Pre-existing, app-wide findings (see docs/development/TESTING.md, "Acessibilidade"):
 * - FeitozaUI helper text uses `textMuted` #64748B on its dark `Surface` #0D1220 (3.92:1).
 * - The theme toggle's visible text ("Tema: claro") is not part of its aria-label.
 */
export const appWideKnownIssues: KnownAxeIssue[] = [
  {
    rule: 'color-contrast',
    // Only the FeitozaUI field helpers already on the scanned screens; a new helper must be fixed.
    target: /^#(resume-content|resume-confirmed|kit-questions|manual-job-[a-z-]+)-helper\b/,
    reason: 'FeitozaUI helper text on Surface',
  },
  {
    rule: 'label-content-name-mismatch',
    target: /Mudar para tema/,
    reason: 'theme toggle label vs visible text',
  },
];

/**
 * WCAG 2.1 A/AA scan of the current page (or only of `scope`, a CSS selector, when the rest of
 * the page predates the change under test); fails on anything not listed as known.
 */
export async function expectNoAxeViolations(
  page: Page,
  known: KnownAxeIssue[] = [],
  scope?: string,
) {
  const allowed = [...appWideKnownIssues, ...known];
  let builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
  if (scope) builder = builder.include(scope);
  const results = await builder.analyze();
  const unexpected: string[] = [];
  const tolerated: string[] = [];
  for (const violation of results.violations)
    for (const node of violation.nodes) {
      const target = node.target.join(' ');
      const line = `${violation.id} [${violation.impact}] ${target} :: ${node.any[0]?.message ?? ''}`;
      const match = allowed.find(
        (issue) => issue.rule === violation.id && issue.target.test(`${target} ${node.html}`),
      );
      (match ? tolerated : unexpected).push(match ? `${line} (known: ${match.reason})` : line);
    }
  if (tolerated.length)
    test.info().annotations.push({ type: 'axe-known', description: tolerated.join('\n') });
  expect(unexpected, 'axe WCAG 2.1 A/AA violations').toEqual([]);
}
