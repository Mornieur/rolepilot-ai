import 'server-only';

import { randomUUID } from 'node:crypto';

import { AuthenticationRequiredError, AuthorizationError } from '@/features/auth/server/auth';

/**
 * What kind of failure a section hit, so the page can say the right thing:
 * - `permission`: the person cannot see this (session expired, another person's profile);
 * - `transient`: worth trying again (timeout, network, 5xx, rate limit);
 * - `error`: a real fault (bad request, unexpected data, bug) — retrying alone will not fix it.
 * A legitimately empty result is not a failure and never goes through here.
 */
export type FailureKind = 'permission' | 'transient' | 'error';

/** A safe description of a failed operation: no SQL, filters, ids, stack or raw messages. */
export type SectionFailure = {
  /** Short, fixed pt-BR name of what failed, e.g. "carregar decisões". */
  operation: string;
  /** PostgREST/Postgres code, `HTTP_<status>`, or a fixed category such as `TIMEOUT`. */
  code: string;
  /** Correlation reference, also written to the server log, for the person to quote. */
  reference: string;
  kind: FailureKind;
};

const permissionCodes = new Set([
  '42501',
  'PGRST301',
  'PGRST302',
  'HTTP_401',
  'HTTP_403',
  'UNAUTHENTICATED',
  'FORBIDDEN',
]);

function codeOf(error: unknown): string {
  if (error instanceof AuthenticationRequiredError) return 'UNAUTHENTICATED';
  if (error instanceof AuthorizationError) return 'FORBIDDEN';
  if (error && typeof error === 'object') {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string' && /^[A-Za-z0-9_]{1,40}$/.test(code)) return code;
    const name = (error as { name?: unknown }).name;
    if (name === 'TimeoutError' || name === 'AbortError') return 'TIMEOUT';
  }
  if (error instanceof Error && error.message === 'timeout') return 'TIMEOUT';
  return 'UNEXPECTED';
}

export function failureKind(code: string): FailureKind {
  if (permissionCodes.has(code)) return 'permission';
  if (code === 'TIMEOUT' || code === 'HTTP_429' || code === 'UNKNOWN' || /^HTTP_5\d\d$/.test(code))
    return 'transient';
  return 'error';
}

/**
 * Describes a failure and logs it once, server-side, with the same reference the page shows.
 * The log carries only the operation, code and reference: never request data or messages.
 */
export function describeFailure(operation: string, error: unknown): SectionFailure {
  const code = codeOf(error);
  const failure: SectionFailure = {
    operation,
    code,
    reference: randomUUID().slice(0, 8),
    kind: failureKind(code),
  };
  console.error(
    JSON.stringify({
      event: 'section_failed',
      operation: failure.operation,
      code: failure.code,
      reference: failure.reference,
    }),
  );
  return failure;
}

export type Section<T> = { ok: true; data: T } | { ok: false; failure: SectionFailure };

/** Runs one independent section; its failure is reported and contained, never rethrown. */
export async function loadSection<T>(
  operation: string,
  load: () => Promise<T>,
): Promise<Section<T>> {
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    return { ok: false, failure: describeFailure(operation, error) };
  }
}
