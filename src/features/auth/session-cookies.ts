/** Shared by the proxy and the server actions, so both write the session the same way. */
export const accessTokenCookie = 'rolepilot-access-token';
export const refreshTokenCookie = 'rolepilot-refresh-token';

export const sessionCookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: 60 * 60 * 24 * 7,
});

/** Only a path inside the app: anything a browser could read as another site becomes the home. */
export function safeNextPath(value: unknown) {
  if (typeof value !== 'string' || !/^\/[^\\\u0000-\u001f]*$/.test(value)) return '/';
  // Checked after the browser's own normalization: "/.//other.site" becomes "//other.site".
  const base = 'http://app.invalid';
  const url = URL.canParse(value, base) ? new URL(value, base) : null;
  if (!url || url.origin !== base || url.pathname.startsWith('//')) return '/';
  if (/^\/login(?:\/|$)/.test(url.pathname)) return '/';
  return `${url.pathname}${url.search}`;
}
