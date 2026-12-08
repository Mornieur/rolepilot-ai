/**
 * Options for `new GoogleGenAI(...)`. `GEMINI_BASE_URL` exists only for local tests (the E2E fake
 * Gemini): it is honored solely for a loopback host and never in production builds.
 */
export function geminiClientOptions(apiKey: string | undefined) {
  const baseUrl = loopbackTestBaseUrl();
  return baseUrl ? { apiKey, httpOptions: { baseUrl } } : { apiKey };
}

function loopbackTestBaseUrl() {
  const raw = process.env.GEMINI_BASE_URL?.trim();
  if (!raw || process.env.NODE_ENV === 'production') return undefined;
  try {
    const url = new URL(raw);
    return ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ? url.origin : undefined;
  } catch {
    return undefined;
  }
}
