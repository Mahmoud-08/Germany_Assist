// The ways a fetch can fail. Same words as the FetchFailure enum in app/api/prisma/schema.prisma.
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
  'pdf_no_text',
  'pdf_unreadable',
] as const;

export type FetchFailure = (typeof FETCH_FAILURES)[number];

// The two kinds of document we read. Anything else is `unsupported_type`.
export type PageKind = 'html' | 'pdf';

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
      // What the bytes are, decided from the content type (or a .pdf address).
      kind: PageKind;
      body: Buffer;
    }
  | ({ ok: false } & Failure);

// Thrown by helpers that cannot return a FetchOutcome (the robots.txt reader), caught by the job.
export class FailureError extends Error {
  constructor(readonly failure: Failure) {
    super(failure.detail);
  }
}
