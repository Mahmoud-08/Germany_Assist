import type { Failure } from './types.js';

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const BASE_WAIT_MS = 60_000;

// Retry-After is either a number of seconds ("120") or an HTTP date. Returns milliseconds to wait,
// or undefined when the header is missing or unreadable.
export function parseRetryAfter(
  value: string | null | undefined,
  now: number = Date.now(),
): number | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed) * 1000;
  const date = Date.parse(trimmed);
  if (Number.isNaN(date)) return undefined;
  return Math.max(0, date - now);
}

// How long to wait before try number `attempt` (1 = the first failure): 1 min, 2, 4, 8... capped at 6 h.
export function backoffMs(attempt: number): number {
  return Math.min(SIX_HOURS_MS, BASE_WAIT_MS * 2 ** Math.max(0, attempt - 1));
}

// The wait before the next try: what the site asked for if it asked for more than our own backoff,
// never more than 6 hours.
export function waitBeforeRetryMs(
  attempt: number,
  retryAfterMs?: number,
): number {
  return Math.min(
    SIX_HOURS_MS,
    Math.max(backoffMs(attempt), retryAfterMs ?? 0),
  );
}

// Turns an HTTP status into a failure class. Returns null for a good answer (2xx).
export function classifyStatus(
  status: number,
  retryAfter: string | null | undefined,
  now: number = Date.now(),
): Failure | null {
  if (status >= 200 && status < 300) return null;
  const detail = `HTTP ${status}`;
  if (status === 401) return { failure: 'needs_login', detail };
  if (status === 403) return { failure: 'blocked', detail };
  if (status === 404 || status === 410) {
    return { failure: 'not_found', detail };
  }
  if (status === 429 || status === 503) {
    return {
      failure: 'temporary',
      detail,
      retryAfterMs: parseRetryAfter(retryAfter, now),
      pauseHost: true,
    };
  }
  if (status === 408 || status >= 500) {
    return {
      failure: 'temporary',
      detail,
      retryAfterMs: parseRetryAfter(retryAfter, now),
    };
  }
  // Any other answer (a redirect we could not follow, another 4xx) is treated as "refused".
  return { failure: 'blocked', detail };
}

// Node error codes that mean "the HTTPS certificate is wrong". Waiting does not fix these.
const CERTIFICATE_CODES = new Set([
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'CERT_HAS_EXPIRED',
  'ERR_TLS_CERT_ALTNAME_INVALID',
]);

// A network error or a timeout: temporary, only this page waits. A certificate problem is not
// temporary: retrying eight times over hours would change nothing.
export function classifyError(error: unknown): Failure {
  const name = error instanceof Error ? error.name : '';
  if (name === 'TimeoutError' || name === 'AbortError') {
    return { failure: 'temporary', detail: 'timeout' };
  }
  const message = error instanceof Error ? error.message : String(error);
  const code = (error as { cause?: { code?: unknown } } | undefined)?.cause
    ?.code;
  if (typeof code === 'string' && CERTIFICATE_CODES.has(code)) {
    return { failure: 'bad_certificate', detail: `${code} (${message})` };
  }
  const cause =
    error instanceof Error && error.cause instanceof Error
      ? `: ${error.cause.message}`
      : '';
  return { failure: 'temporary', detail: `network error (${message}${cause})` };
}
