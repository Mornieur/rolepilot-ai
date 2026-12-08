/**
 * The chosen theme lives in a cookie so the server renders <html data-theme> already correct:
 * no flash on first paint, reloads or navigation. Without a choice the attribute is absent and
 * CSS follows the operating system (prefers-color-scheme), also without JavaScript.
 */
export type Theme = 'light' | 'dark';

export const themeCookie = 'rolepilot-theme';
const oneYear = 60 * 60 * 24 * 365;

export function parseTheme(value: string | undefined | null): Theme | null {
  return value === 'light' || value === 'dark' ? value : null;
}

/** Browser-only: persists the choice for the server and applies it to the document. */
export function applyTheme(theme: Theme) {
  document.cookie = `${themeCookie}=${theme}; Path=/; Max-Age=${oneYear}; SameSite=Lax`;
  document.documentElement.dataset.theme = theme;
}
