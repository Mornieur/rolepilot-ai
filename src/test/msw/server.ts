import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, expect } from 'vitest';

/**
 * One MSW server for HTTP adapter tests. Unhandled requests are answered with a network
 * error *and* recorded, because the adapters translate network errors into a normal
 * "unavailable" result: without the explicit assertion a stray real request could pass
 * silently.
 */
export const server = setupServer();
const unhandled: string[] = [];

function frameUrl(frame: unknown) {
  const candidate = frame as { request?: Request; data?: { request?: Request } };
  return (candidate.request ?? candidate.data?.request)?.url ?? 'unknown request';
}

export function installMockNetwork() {
  beforeAll(() =>
    server.listen({
      onUnhandledFrame: ({ frame, defaults }) => {
        unhandled.push(frameUrl(frame));
        defaults.error();
      },
    }),
  );
  afterEach(() => {
    server.resetHandlers();
    expect(unhandled.splice(0), 'requests without a mocked handler').toEqual([]);
  });
  afterAll(() => server.close());
}
