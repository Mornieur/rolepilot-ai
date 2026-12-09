import { describe, expect, it, vi } from 'vitest';

import { PagedReadError, READ_PAGE_SIZE, readAllPages, readErrorCode } from './paged-reads';

/** A fake PostgREST table that, like the hosted API, never returns more than 1,000 rows. */
function table(total: number) {
  const rows = Array.from({ length: total }, (_, index) => ({ id: index }));
  const readPage = vi.fn(async (from: number, to: number) => ({
    data: rows.slice(from, Math.min(to + 1, from + 1000)),
    error: null,
  }));
  return { rows, readPage };
}

describe('readAllPages', () => {
  it.each([0, 1, 999, 1000, 1001, 2500])('returns all %i rows', async (total) => {
    const { rows, readPage } = table(total);
    await expect(readAllPages('ler', readPage)).resolves.toEqual(rows);
    expect(readPage).toHaveBeenCalledTimes(Math.floor(total / READ_PAGE_SIZE) + 1);
  });

  it('asks for contiguous, non-overlapping ranges', async () => {
    const { readPage } = table(2500);
    await readAllPages('ler', readPage);
    expect(readPage.mock.calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it('turns a failed page into a safe error with the operation and code', async () => {
    const failure = await readAllPages('carregar decisões', async () => ({
      data: null,
      error: { code: '', message: 'URI too long: secret ids' },
      status: 400,
    })).catch((error) => error);
    expect(failure).toBeInstanceOf(PagedReadError);
    expect(failure).toMatchObject({ operation: 'carregar decisões', code: 'HTTP_400' });
    expect(String(failure.message)).not.toContain('secret');
  });

  it('prefers the PostgREST code over the HTTP status', () => {
    expect(readErrorCode({ error: { code: 'PGRST103' }, status: 416 })).toBe('PGRST103');
    expect(readErrorCode({ error: {} })).toBe('UNKNOWN');
  });

  it('stops a source that never ends', async () => {
    const endless = vi.fn(async () => ({ data: Array.from({ length: 10 }), error: null }));
    await expect(readAllPages('ler', endless, 10)).rejects.toMatchObject({
      code: 'TOO_MANY_PAGES',
    });
  });
});
