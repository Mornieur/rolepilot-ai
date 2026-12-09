import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { AuthenticationRequiredError, AuthorizationError } from '@/features/auth/server/auth';
import { describeFailure, failureKind, loadSection } from './diagnostics';

vi.mock('@/features/auth/server/auth', () => {
  class AuthenticationRequiredError extends Error {}
  class AuthorizationError extends Error {}
  return { AuthenticationRequiredError, AuthorizationError };
});

describe('section diagnostics', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => undefined));

  it.each([
    [{ code: 'HTTP_400' }, 'HTTP_400', 'error'],
    [{ code: 'HTTP_414' }, 'HTTP_414', 'error'],
    [{ code: 'HTTP_503' }, 'HTTP_503', 'transient'],
    [{ code: 'HTTP_429' }, 'HTTP_429', 'transient'],
    [new Error('timeout'), 'TIMEOUT', 'transient'],
    [{ code: '42501' }, '42501', 'permission'],
    [new AuthenticationRequiredError(), 'UNAUTHENTICATED', 'permission'],
    [new AuthorizationError(), 'FORBIDDEN', 'permission'],
    [new Error('anything'), 'UNEXPECTED', 'error'],
  ])('classifies %o as %s / %s', (error, code, kind) => {
    expect(describeFailure('carregar decisões', error)).toMatchObject({ code, kind });
  });

  it('logs only the operation, code and reference', () => {
    const failure = describeFailure('carregar decisões', {
      code: 'HTTP_400',
      message: 'select=job_id&job_id=in.(secret)',
    });
    expect(failure.reference).toMatch(/^[0-9a-f]{8}$/);
    const logged = JSON.parse(vi.mocked(console.error).mock.calls.at(-1)![0] as string);
    expect(logged).toEqual({
      event: 'section_failed',
      operation: 'carregar decisões',
      code: 'HTTP_400',
      reference: failure.reference,
    });
  });

  it('never trusts an unsafe code string', () => {
    expect(describeFailure('x', { code: 'in.(a,b) drop' }).code).toBe('UNEXPECTED');
    expect(failureKind('UNKNOWN')).toBe('transient');
  });

  it('contains a section failure instead of rethrowing', async () => {
    await expect(loadSection('x', async () => 1)).resolves.toEqual({ ok: true, data: 1 });
    await expect(
      loadSection('x', async () => {
        throw { code: 'HTTP_400' };
      }),
    ).resolves.toMatchObject({ ok: false, failure: { code: 'HTTP_400' } });
  });
});
