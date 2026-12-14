import { describe, expect, it } from 'vitest';
import { ApiKeyError, DailyQuotaError } from './client.js';
import { createGroqClient, isDailyLimit, waitMs } from './groq.js';

// GM-68: the Groq client with a fake fetch and no real waiting.

const request = {
  model: 'groq/openai/gpt-oss-120b',
  system: 'sys',
  user: 'pages',
};

function fake(
  responses: {
    status: number;
    body: object;
    headers?: Record<string, string>;
  }[],
) {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const fetchFn = ((url: string, init: RequestInit) => {
    calls.push({
      url,
      body: JSON.parse(init.body as string) as Record<string, unknown>,
    });
    const r = responses.shift()!;
    return Promise.resolve(
      new Response(JSON.stringify(r.body), {
        status: r.status,
        headers: r.headers,
      }),
    );
  }) as unknown as typeof fetch;
  const slept: number[] = [];
  const client = createGroqClient('key', {
    rpm: 1000,
    fetch: fetchFn,
    sleep: (ms) => {
      slept.push(ms);
      return Promise.resolve();
    },
    now: () => 0,
  });
  return { client, calls, slept };
}

const ok = {
  status: 200,
  body: {
    model: 'openai/gpt-oss-120b',
    choices: [{ message: { content: '{"a":1}' }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 90000, completion_tokens: 800 },
  },
};

describe('createGroqClient', () => {
  it('sends the strict JSON schema to the model without the groq/ prefix', async () => {
    const { client, calls } = fake([ok]);
    const reply = await client.extract(request);
    expect(calls[0].body.model).toBe('openai/gpt-oss-120b');
    expect(calls[0].body.response_format).toMatchObject({
      type: 'json_schema',
      json_schema: { strict: true },
    });
    expect(reply).toMatchObject({
      kind: 'answer',
      stopReason: 'end_turn',
      model: 'groq/openai/gpt-oss-120b',
      text: '{"a":1}',
      usage: { inputTokens: 90000, outputTokens: 800 },
    });
  });

  it('waits out a per-minute limit, then answers', async () => {
    const { client, slept } = fake([
      {
        status: 429,
        body: {
          error: {
            message:
              'Rate limit reached on tokens per minute (TPM). Please try again in 12.5s.',
          },
        },
      },
      ok,
    ]);
    expect((await client.extract(request)).kind).toBe('answer');
    expect(slept).toContain(12500);
  });

  it('is "fed up" on a daily limit, a very long wait, or a request bigger than its limit', async () => {
    for (const r of [
      {
        status: 429,
        body: {
          error: {
            message: 'Rate limit reached on requests per day (RPD): Limit 1000',
          },
        },
      },
      {
        status: 429,
        body: { error: { message: 'limit' } },
        headers: { 'retry-after': '3600' },
      },
      {
        status: 413,
        body: {
          error: {
            message: 'Request too large: tokens per minute (TPM): Limit 8000',
          },
        },
      },
    ]) {
      const { client } = fake([r]);
      await expect(client.extract(request)).rejects.toBeInstanceOf(
        DailyQuotaError,
      );
    }
  });

  it('a refused key is an ApiKeyError', async () => {
    const { client } = fake([
      { status: 401, body: { error: { message: 'Invalid API Key' } } },
    ]);
    await expect(client.extract(request)).rejects.toBeInstanceOf(ApiKeyError);
  });
});

describe('waitMs and isDailyLimit', () => {
  it('reads Retry-After or "try again in"', () => {
    expect(waitMs('30', '')).toBe(30000);
    expect(waitMs(null, 'Please try again in 7m12s.')).toBe(432000);
    expect(waitMs(null, 'try again in 350ms')).toBe(350);
    expect(waitMs(null, 'nothing')).toBeNull();
  });
  it('knows a daily limit by its name', () => {
    expect(isDailyLimit('tokens per day (TPD)')).toBe(true);
    expect(isDailyLimit('tokens per minute (TPM)')).toBe(false);
  });
});
