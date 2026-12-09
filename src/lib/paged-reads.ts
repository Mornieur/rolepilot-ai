/**
 * Complete, bounded reads against PostgREST.
 *
 * Two production limits shape every list read in RolePilot:
 * - The Supabase gateway rejects long request URLs before PostgREST sees them (HTTP 400 from
 *   the hosted gateway, 414 locally). 763 job ids in one `in.(...)` filter made a ~30 KB URL
 *   and took down the Caixa, the matching diagnostics and Avaliar vagas. So list reads filter
 *   by a natural scope (the profile, the company) and join in the server, never by id lists.
 * - PostgREST caps each response at `max-rows` (1,000 on hosted projects) and silently returns
 *   the first page. So list reads go page by page with `.range()` until a short page.
 */

/** Not above PostgREST's hosted `max-rows` (1,000), so a short page always means the end. */
export const READ_PAGE_SIZE = 1000;
/** Upper bound so a misbehaving source can never loop forever (100k rows). */
const MAX_PAGES = 100;

type ReadError = { code?: string; message?: string } | null;
type ReadResult<T> = { data: T[] | null; error: ReadError; status?: number };

/** A failed read with a safe description: operation and code, never the request or its data. */
export class PagedReadError extends Error {
  readonly operation: string;
  readonly code: string;

  constructor(operation: string, code: string) {
    super(`Read failed: ${operation} (${code})`);
    this.name = 'PagedReadError';
    this.operation = operation;
    this.code = code;
  }
}

/** The PostgREST error code when there is one, otherwise the HTTP status (e.g. `HTTP_400`). */
export function readErrorCode(result: { error: ReadError; status?: number }) {
  if (result.error?.code) return result.error.code;
  if (result.status) return `HTTP_${result.status}`;
  return 'UNKNOWN';
}

/**
 * Reads every page of a query. `readPage` receives inclusive `from`/`to` offsets for `.range()`;
 * the query must have a deterministic order (end it with a unique column) so pages neither
 * overlap nor skip rows.
 */
export async function readAllPages<T>(
  operation: string,
  readPage: (from: number, to: number) => PromiseLike<ReadResult<T>>,
  pageSize = READ_PAGE_SIZE,
): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const from = page * pageSize;
    const result = await readPage(from, from + pageSize - 1);
    if (result.error) throw new PagedReadError(operation, readErrorCode(result));
    const data = result.data ?? [];
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
  throw new PagedReadError(operation, 'TOO_MANY_PAGES');
}
