// The ways a fetch can fail. Same words as the FetchFailure enum in api/prisma/schema.prisma.
export const FETCH_FAILURES = [
  'temporary',
  'blocked',
  'robots_disallowed',
  'bad_certificate',
  'needs_login',
  'not_found',
  'needs_browser',
  'unsupported_type',
  'too_large',
] as const;

export type FetchFailure = (typeof FETCH_FAILURES)[number];

// A failed fetch, described. `retryAfterMs` is what the site asked for (Retry-After), if anything.
// `pauseHost` means the site is rate-limiting us, so its other pages should wait too.
export interface Failure {
  failure: FetchFailure;
  detail: string;
  retryAfterMs?: number;
  pauseHost?: boolean;
}

export type FetchOutcome =
  | {
      ok: true;
      finalUrl: string;
      status: number;
      contentType: string;
      body: Buffer;
    }
  | ({ ok: false } & Failure);

// Thrown by helpers that cannot return a FetchOutcome (the robots.txt reader), caught by the job.
export class FailureError extends Error {
  constructor(readonly failure: Failure) {
    super(failure.detail);
  }
}
