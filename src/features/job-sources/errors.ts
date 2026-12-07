export type JobSourceErrorCode =
  'invalid-board' | 'not-found' | 'timeout' | 'unavailable' | 'invalid-response';

export class JobSourceError extends Error {
  constructor(
    public readonly code: JobSourceErrorCode,
    message: string,
  ) {
    super(message);
  }
}
