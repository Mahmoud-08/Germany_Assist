import { describe, expect, it } from 'vitest';
import { ApiKeyError, DailyQuotaError } from './client.js';
import { createGeminiClient, replyOf } from './gemini.js';

// The parts of the request body the tests look at.
interface SentBody {
  systemInstruction: { parts: { text: string }[] };
  contents: { parts: { text: string }[] }[];
  generationConfig: {
    responseMimeType: string;
    responseJsonSchema: { properties: Record<string, unknown> };
  };
}

// A fake Gemini API: answers the queued responses in order and records each request.
function fakeApi(responses: Array<{ status: number; body: unknown }>) {
  const requests: Array<{
    url: string;
    headers: Record<string, string>;
    body: SentBody;
  }> = [];
  const fetch = ((url: string, init: RequestInit) => {
    requests.push({
      url,
      headers: init.headers as Record<string, string>,
      body: JSON.parse(init.body as string) as SentBody,
    });
    const next = responses.shift();
    if (!next) return Promise.reject(new Error('no more fake responses'));
    return Promise.resolve(
      new Response(JSON.stringify(next.body), { status: next.status }),
    );
  }) as typeof globalThis.fetch;
  return { fetch, requests };
}

// A fake clock: sleeping only moves the time forward and records how long.
function fakeClock() {
  let t = 1_000_000;
  const slept: number[] = [];
  return {
    now: () => t,
    sleep: (ms: number) => {
      slept.push(ms);
      t += ms;
      return Promise.resolve();
    },
    slept,
  };
}

const ok = (text: string, finishReason = 'STOP', extra = {}) => ({
  status: 200,
  body: {
    candidates: [{ content: { parts: [{ text }] }, finishReason }],
    usageMetadata: {
      promptTokenCount: 1000,
      candidatesTokenCount: 50,
      thoughtsTokenCount: 200,
    },
    modelVersion: 'gemini-4-hydrogen-001',
    ...extra,
  },
});
const ask = { model: 'gemini-4-hydrogen', system: 'rules', user: 'pages' };

function client(responses: Array<{ status: number; body: unknown }>, rpm = 60) {
  const api = fakeApi(responses);
  const clock = fakeClock();
  const c = createGeminiClient('test-key', {
    rpm,
    fetch: api.fetch,
    sleep: clock.sleep,
    now: clock.now,
  });
  return { c, api, clock };
}

describe('the request', () => {
  it('sends the key in a header, the rules, the pages and the answer schema', async () => {
    const { c, api } = client([ok('{}')]);
    await c.extract(ask);
    const [req] = api.requests;
    expect(req.url).toContain('/models/gemini-4-hydrogen:generateContent');
    expect(req.headers['x-goog-api-key']).toBe('test-key');
    // Never in the address, where it could end up in a log.
    expect(req.url).not.toContain('test-key');
    expect(req.body.systemInstruction.parts[0].text).toBe('rules');
    expect(req.body.contents[0].parts[0].text).toBe('pages');
    expect(req.body.generationConfig.responseMimeType).toBe('application/json');
    expect(
      req.body.generationConfig.responseJsonSchema.properties,
    ).toHaveProperty('document');
  });
});

describe('reading the answer', () => {
  it('a normal answer: text, model version, tokens (thinking counted as output)', async () => {
    const { c } = client([ok('{"a":1}')]);
    expect(await c.extract(ask)).toEqual({
      kind: 'answer',
      stopReason: 'end_turn',
      model: 'gemini-4-hydrogen-001',
      text: '{"a":1}',
      usage: {
        inputTokens: 1000,
        outputTokens: 250,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
      },
    });
  });

  it('leaves out the thinking parts', () => {
    const reply = replyOf('m', {
      candidates: [
        {
          content: {
            parts: [{ text: 'my notes', thought: true }, { text: '{"a":1}' }],
          },
          finishReason: 'STOP',
        },
      ],
    });
    expect(reply).toMatchObject({ kind: 'answer', text: '{"a":1}' });
  });

  it('an answer cut off at the limit says max_tokens, so run.ts asks again', async () => {
    const { c } = client([ok('{"a":', 'MAX_TOKENS')]);
    expect(await c.extract(ask)).toMatchObject({
      kind: 'answer',
      stopReason: 'max_tokens',
    });
  });

  it('a safety block is a refusal, not an answer', async () => {
    const { c } = client([ok('', 'SAFETY')]);
    expect(await c.extract(ask)).toMatchObject({
      kind: 'refusal',
      detail: 'SAFETY',
    });
    const blocked = replyOf('m', { promptFeedback: { blockReason: 'OTHER' } });
    expect(blocked).toMatchObject({
      kind: 'refusal',
      detail: 'prompt blocked: OTHER',
    });
  });

  it('a 400 is a rejected request, returned (not thrown, not retried)', async () => {
    const { c, api } = client([
      {
        status: 400,
        body: {
          error: { status: 'INVALID_ARGUMENT', message: 'schema too large' },
        },
      },
    ]);
    expect(await c.extract(ask)).toMatchObject({ kind: 'bad_request' });
    expect(api.requests).toHaveLength(1);
  });
});

describe('the free tier', () => {
  const busy = {
    status: 503,
    body: { error: { status: 'UNAVAILABLE', message: 'high demand' } },
  };

  it('busy (503): waits 10 s, 30 s, then succeeds', async () => {
    const { c, clock } = client([busy, busy, ok('{}')]);
    expect(await c.extract(ask)).toMatchObject({ kind: 'answer' });
    expect(clock.slept.filter((ms) => ms >= 10_000)).toEqual([10_000, 30_000]);
  });

  it('still busy after every wait: throws, so pg-boss tries again later', async () => {
    const { c, api } = client([busy, busy, busy, busy]);
    await expect(c.extract(ask)).rejects.toThrow(/503 UNAVAILABLE/);
    expect(api.requests).toHaveLength(4);
  });

  it('per-minute limit (429): waits as long as Google says, then succeeds', async () => {
    const { c, clock } = client([
      {
        status: 429,
        body: {
          error: {
            status: 'RESOURCE_EXHAUSTED',
            message: 'quota',
            details: [
              {
                '@type': 'type.googleapis.com/google.rpc.QuotaFailure',
                violations: [
                  {
                    quotaId:
                      'GenerateRequestsPerMinutePerProjectPerModel-FreeTier',
                  },
                ],
              },
              {
                '@type': 'type.googleapis.com/google.rpc.RetryInfo',
                retryDelay: '37s',
              },
            ],
          },
        },
      },
      ok('{}'),
    ]);
    expect(await c.extract(ask)).toMatchObject({ kind: 'answer' });
    expect(clock.slept).toContain(37_000);
  });

  it('daily limit (429): throws DailyQuotaError at once, no waiting, no paid fallback', async () => {
    const { c, api } = client([
      {
        status: 429,
        body: {
          error: {
            status: 'RESOURCE_EXHAUSTED',
            message: 'quota',
            details: [
              {
                violations: [
                  {
                    quotaId:
                      'GenerateRequestsPerDayPerProjectPerModel-FreeTier',
                  },
                ],
              },
            ],
          },
        },
      },
    ]);
    await expect(c.extract(ask)).rejects.toBeInstanceOf(DailyQuotaError);
    expect(api.requests).toHaveLength(1);
  });

  it('a refused key (403) throws ApiKeyError at once, no retry', async () => {
    const { c, api } = client([
      {
        status: 403,
        body: { error: { status: 'PERMISSION_DENIED', message: 'key' } },
      },
    ]);
    await expect(c.extract(ask)).rejects.toBeInstanceOf(ApiKeyError);
    expect(api.requests).toHaveLength(1);
  });

  // Found in the real GM-66 run: Google answers an invalid key with 400, which must not be stored
  // as a failed run like a rejected request.
  it('"API key not valid" (400) is a key problem, not a bad request', async () => {
    const { c } = client([
      {
        status: 400,
        body: {
          error: {
            status: 'INVALID_ARGUMENT',
            message: 'API key not valid. Please pass a valid API key.',
            details: [{ reason: 'API_KEY_INVALID' }],
          },
        },
      },
    ]);
    await expect(c.extract(ask)).rejects.toBeInstanceOf(ApiKeyError);
  });

  it('the pacer spaces requests by 60 / RPM seconds', async () => {
    const { c, clock } = client([ok('{}'), ok('{}'), ok('{}')], 6);
    await c.extract(ask);
    await c.extract(ask);
    await c.extract(ask);
    // 6 per minute = one every 10 s: the 2nd and 3rd request each wait 10 s.
    expect(clock.slept).toEqual([10_000, 10_000]);
  });
});
