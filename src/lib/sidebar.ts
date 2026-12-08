/**
 * Whether the desktop sidebar is collapsed lives in a cookie, like the theme (src/lib/theme.ts):
 * the server renders the layout already in the chosen state, so reloads do not jump. Without a
 * choice the sidebar is expanded. The phone drawer ignores this preference.
 */
export const sidebarCookie = 'rolepilot-sidebar';
const oneYear = 60 * 60 * 24 * 365;

export function parseSidebarCollapsed(value: string | undefined | null): boolean {
  return value === 'collapsed';
}

/** Browser-only: persists the choice for the server. */
export function persistSidebarCollapsed(collapsed: boolean) {
  document.cookie = `${sidebarCookie}=${collapsed ? 'collapsed' : 'expanded'}; Path=/; Max-Age=${oneYear}; SameSite=Lax`;
}
