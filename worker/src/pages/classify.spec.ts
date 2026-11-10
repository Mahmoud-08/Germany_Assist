import { describe, expect, it } from 'vitest';
import {
  backoffMs,
  classifyError,
  classifyStatus,
  parseRetryAfter,
  waitBeforeRetryMs,
} from './classify.js';
import { NEXT_ACTION } from './next-actions.js';
import { FETCH_FAILURES } from './types.js';

describe('classifyStatus', () => {
  it('accepts 2xx', () => {
    expect(classifyStatus(200, null)).toBeNull();
  });

  it.each([
    [401, 'needs_login'],
    [403, 'blocked'],
    [404, 'not_found'],
    [410, 'not_found'],
    [429, 'temporary'],
    [503, 'temporary'],
    [500, 'temporary'],
    [504, 'temporary'],
    [408, 'temporary'],
    [400, 'blocked'],
    [451, 'blocked'],
    [301, 'blocked'],
  ])('maps %i to %s', (status, failure) => {
    expect(classifyStatus(status, null)?.failure).toBe(failure);
  });

  it('pauses the whole website on 429 and 503 only, and reads Retry-After', () => {
    expect(classifyStatus(429, '120')).toMatchObject({
      pauseHost: true,
      retryAfterMs: 120_000,
    });
    expect(classifyStatus(503, null)?.pauseHost).toBe(true);
    expect(classifyStatus(500, null)?.pauseHost).toBeUndefined();
  });
});

describe('parseRetryAfter', () => {
  it('reads seconds and HTTP dates, and ignores junk', () => {
    expect(parseRetryAfter('30')).toBe(30_000);
    const now = Date.parse('2026-11-10T10:00:00Z');
    expect(parseRetryAfter('Tue, 10 Nov 2026 10:01:00 GMT', now)).toBe(60_000);
    expect(parseRetryAfter('Tue, 10 Nov 2026 09:00:00 GMT', now)).toBe(0);
    expect(parseRetryAfter('soon')).toBeUndefined();
    expect(parseRetryAfter(null)).toBeUndefined();
  });
});

describe('waiting before a retry', () => {
  it('doubles from one minute and stops at six hours', () => {
    expect(backoffMs(1)).toBe(60_000);
    expect(backoffMs(2)).toBe(120_000);
    expect(backoffMs(4)).toBe(480_000);
    expect(backoffMs(20)).toBe(6 * 3600_000);
  });

  it('obeys a longer Retry-After but never goes over six hours', () => {
    expect(waitBeforeRetryMs(1, 600_000)).toBe(600_000);
    expect(waitBeforeRetryMs(3, 1000)).toBe(240_000);
    expect(waitBeforeRetryMs(1, 99 * 3600_000)).toBe(6 * 3600_000);
  });
});

describe('classifyError', () => {
  it('calls a timeout and a network error temporary', () => {
    const timeout = new Error('t');
    timeout.name = 'TimeoutError';
    expect(classifyError(timeout)).toEqual({
      failure: 'temporary',
      detail: 'timeout',
    });
    expect(classifyError(new TypeError('fetch failed')).failure).toBe(
      'temporary',
    );
  });
});

describe('classifyError, certificates', () => {
  it('does not call a broken certificate temporary', () => {
    const error = new TypeError('fetch failed', {
      cause: Object.assign(new Error('self-signed certificate'), {
        code: 'DEPTH_ZERO_SELF_SIGNED_CERT',
      }),
    });
    expect(classifyError(error).failure).toBe('bad_certificate');
  });

  it('still calls a connection reset temporary', () => {
    const error = new TypeError('fetch failed', {
      cause: Object.assign(new Error('read ECONNRESET'), {
        code: 'ECONNRESET',
      }),
    });
    expect(classifyError(error).failure).toBe('temporary');
  });
});

describe('next actions', () => {
  it('has one for every failure class', () => {
    for (const failure of FETCH_FAILURES) {
      expect(NEXT_ACTION[failure].length).toBeGreaterThan(10);
    }
  });
});
