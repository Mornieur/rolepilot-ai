import { describe, expect, it } from 'vitest';

import { safeNextPath } from './session-cookies';

describe('where the login goes next', () => {
  it('returns to a page of the app, with its query', () => {
    expect(safeNextPath('/opportunities/1?profileId=2')).toBe('/opportunities/1?profileId=2');
  });
  it.each([
    'https://evil.test',
    '//evil.test',
    '/\\evil.test',
    '/\t/evil.test',
    'javascript:alert(1)',
    '/.//evil.test',
    '/..//evil.test',
    '/%2e//evil.test',
    '/x/../login',
    '/login?next=/login',
    '',
    null,
  ])('never leaves the app for %s', (value) => {
    expect(safeNextPath(value)).toBe('/');
  });
});
