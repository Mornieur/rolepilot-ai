import type { NextConfig } from 'next';

/**
 * No page may be framed (clickjacking on decisions and account screens) or have its type guessed.
 * Script sources are not restricted here: Next's inline scripts would need a nonce per request.
 */
const securityHeaders = [
  {
    key: 'Content-Security-Policy',
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
  },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const nextConfig: NextConfig = {
  compiler: { styledComponents: true },
  poweredByHeader: false,
  headers: async () => [{ source: '/(.*)', headers: securityHeaders }],
};

export default nextConfig;
