import { z } from 'zod';
import {
  ApiKeyError,
  DailyQuotaError,
  type ExtractClient,
  type ExtractReply,
  type Usage,
} from './client.js';
import { AnswerSchema } from './schema.js';

// GM-68: Groq as an extra free lane next to the Gemini models (owner, 2026-12-14: "use Groq until
// it says it is fed up"). Plain fetch to Groq's OpenAI-style chat endpoint, no SDK.
//
// Facts from Groq's docs (read 2026-12-14, console.groq.com/docs/structured-outputs and /models):
//   - endpoint https://api.groq.com/openai/v1/chat/completions
//   - strict JSON Schema output ("strict": true) on openai/gpt-oss-120b, openai/gpt-oss-20b and a
//     few others; strict needs every field required and additionalProperties false, which our
//     answer schema already is
//   - openai/gpt-oss-120b: 131,072 tokens of context (one program is up to about 90,000)
// NOT known: the free tier's own limits (the docs' table is for the paid Developer plan). So the
// client reads what Groq says when it refuses, instead of trusting numbers:
//   - 429 with a short wait (Retry-After): wait and try again
//   - 429 with a long wait (more than 10 minutes) or a daily limit named: the lane is "fed up" for
//     today -> DailyQuotaError, the batch hands the program to another lane
//   - 413 (the request is bigger than this model's per-minute token limit): this lane can never
//     read it -> DailyQuotaError too, so the lane stops instead of failing every program
//   - 401/403: ApiKeyError, only the Groq lanes stop
// Model names in EXTRACT_MODELS carry the prefix "groq/" (e.g. groq/openai/gpt-oss-120b:30), so
// the stored extraction says which provider answered.

export const GROQ_PREFIX = 'groq/';
const ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const RESPONSE_SCHEMA = z.toJSONSchema(AnswerSchema);
const MAX_OUTPUT_TOKENS = 32_000;
const BUSY_WAITS_MS = [10_000, 30_000, 60_000];
const MAX_MINUTE_RETRIES = 3;
// A wait longer than this is not "a minute's limit" any more: the lane is done for now.
const LONGEST_WAIT_MS = 10 * 60_000;

export interface GroqOptions {
  rpm: number;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

interface GroqBody {
  model?: string;
  choices?: {
    message?: { content?: string | null; refusal?: string | null };
    finish_reason?: string;
  }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: { message?: string; type?: string; code?: string };
}

const realSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

// "7m12.5s", "45.2s", "350ms" in Groq's message, or the Retry-After header in seconds.
export function waitMs(
  retryAfter: string | null,
  message: string,
): number | null {
  if (retryAfter && /^\d+(\.\d+)?$/.test(retryAfter.trim()))
    return Math.ceil(Number(retryAfter) * 1000);
  const m = /try again in ([\d.hms]+)/i.exec(message);
  if (!m || !m[1]) return null;
  let ms = 0;
  for (const [, n, unit] of m[1].matchAll(/([\d.]+)(h|ms|m|s)/g)) {
    const v = Number(n);
    ms +=
      unit === 'h'
        ? v * 3_600_000
        : unit === 'm'
          ? v * 60_000
          : unit === 's'
            ? v * 1000
            : v;
  }
  return Math.ceil(ms);
}

// True when Groq names a daily limit (requests or tokens per day).
export function isDailyLimit(message: string): boolean {
  return /per day|\(RPD\)|\(TPD\)/i.test(message);
}

export function replyOf(model: string, body: GroqBody): ExtractReply {
  const usage: Usage = {
    inputTokens: body.usage?.prompt_tokens ?? 0,
    outputTokens: body.usage?.completion_tokens ?? 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
  };
  const answeredBy = `${GROQ_PREFIX}${body.model ?? model}`;
  const choice = body.choices?.[0];
  if (choice?.message?.refusal)
    return {
      kind: 'refusal',
      model: answeredBy,
      detail: choice.message.refusal,
      usage,
    };
  const finish = choice?.finish_reason ?? 'unknown';
  return {
    kind: 'answer',
    stopReason:
      finish === 'stop'
        ? 'end_turn'
        : finish === 'length'
          ? 'max_tokens'
          : finish,
    model: answeredBy,
    text: choice?.message?.content ?? '',
    usage,
  };
}

export function createGroqClient(
  apiKey: string,
  options: GroqOptions,
): ExtractClient {
  const doFetch = options.fetch ?? fetch;
  const sleep = options.sleep ?? realSleep;
  const now = options.now ?? Date.now;
  const gapMs = Math.ceil(60_000 / options.rpm);
  let nextStart = 0;

  async function paced(): Promise<void> {
    const t = now();
    const start = Math.max(t, nextStart);
    nextStart = start + gapMs;
    if (start > t) await sleep(start - t);
  }

  return {
    async extract({ model, system, user, schema }) {
      // "groq/openai/gpt-oss-120b" -> "openai/gpt-oss-120b" for the API.
      const apiModel = model.startsWith(GROQ_PREFIX)
        ? model.slice(GROQ_PREFIX.length)
        : model;
      const body = JSON.stringify({
        model: apiModel,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'answer',
            strict: true,
            schema: schema ? z.toJSONSchema(schema) : RESPONSE_SCHEMA,
          },
        },
        max_completion_tokens: MAX_OUTPUT_TOKENS,
      });
      let busy = 0;
      let perMinute = 0;
      for (;;) {
        await paced();
        const res = await doFetch(ENDPOINT, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${apiKey}`,
          },
          body,
        });
        const json = (await res.json().catch(() => ({}))) as GroqBody;
        if (res.ok) return replyOf(apiModel, json);

        const message = json.error?.message ?? 'no message';
        const detail = `${res.status} ${json.error?.code ?? json.error?.type ?? ''}: ${message}`;
        if (res.status === 401 || res.status === 403)
          throw new ApiKeyError(`Groq ${detail}`);
        if (res.status === 413)
          throw new DailyQuotaError(
            `Groq ${apiModel}: the program is larger than this model's free per-minute token limit (${message})`,
          );
        if (res.status === 429) {
          const wait = waitMs(res.headers.get('retry-after'), message);
          if (
            isDailyLimit(message) ||
            (wait !== null && wait > LONGEST_WAIT_MS)
          )
            throw new DailyQuotaError(`Groq ${detail}`);
          if (perMinute++ < MAX_MINUTE_RETRIES) {
            await sleep(wait ?? 60_000);
            continue;
          }
        }
        if (res.status === 400) return { kind: 'bad_request', detail };
        if (res.status >= 500 && busy < BUSY_WAITS_MS.length) {
          await sleep(BUSY_WAITS_MS[busy++]);
          continue;
        }
        throw new Error(`Groq API ${detail}`);
      }
    },
  };
}
