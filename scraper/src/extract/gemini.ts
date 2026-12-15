import { z } from 'zod';
import {
  ApiKeyError,
  DailyQuotaError,
  type ExtractClient,
  type ExtractReply,
  type Usage,
} from './client.js';
import { AnswerSchema } from './schema.js';

// The only file that talks to the Gemini API (GM-66). Free tier with the owner's own key from
// Google AI Studio: no billing, ever. Plain fetch to the REST endpoint, so no SDK to install.
//
// What the free tier does, and what we do about it:
//   - 503 "high demand": common at busy times. Wait and try again (10 s, 30 s, 60 s), then give up
//     and let pg-boss retry the job later.
//   - 429, per-minute quota: wait as long as Google says (RetryInfo), then try again.
//   - 429, per-day quota: throw DailyQuotaError; the job re-queues the program for after the
//     reset (midnight Pacific time). We never switch to a paid tier or another model on our own.
//   - The pacer keeps us under the requests-per-minute limit in the first place.

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

// The answer's JSON Schema, sent so the model must answer in that shape. Gemini accepts "a subset
// of JSON Schema" and ignores keywords it doesn't know; our zod check after the answer (run.ts)
// stays the real guard.
const RESPONSE_SCHEMA = z.toJSONSchema(AnswerSchema);

// Room for the thinking plus the JSON answer.
const MAX_OUTPUT_TOKENS = 32_000;
const BUSY_WAITS_MS = [10_000, 30_000, 60_000];
// GM-68: a request that gets no answer is dropped after this long. Without it, a connection that
// died (the laptop's network paused while locked) left a lane waiting forever. A group request
// takes 2 to 5 minutes; the error sends the group back to the queue for another try.
const REQUEST_TIMEOUT_MS = 10 * 60_000;
const MAX_MINUTE_RETRIES = 3;
// GM-68: a "wait" longer than this is not a per-minute limit: the lane stops for today (it hung
// for hours once, sleeping on a long retry delay).
const MAX_WAIT_MS = 5 * 60_000;

export interface GeminiOptions {
  // Requests per minute we allow ourselves (EXTRACT_RPM). Spaces the requests out evenly.
  rpm: number;
  // Injected in tests: no network, no real waiting.
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const realSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

// The parts of Gemini's answer we read. Everything else is ignored.
interface GeminiBody {
  candidates?: {
    content?: { parts?: { text?: string; thought?: boolean }[] };
    finishReason?: string;
  }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
    cachedContentTokenCount?: number;
  };
  modelVersion?: string;
  error?: {
    code?: number;
    status?: string;
    message?: string;
    details?: {
      '@type'?: string;
      retryDelay?: string;
      violations?: { quotaId?: string }[];
    }[];
  };
}

// A finish reason that means the model would not answer (safety and similar), not a normal stop.
const DECLINED = new Set([
  'SAFETY',
  'RECITATION',
  'BLOCKLIST',
  'PROHIBITED_CONTENT',
  'SPII',
  'IMAGE_SAFETY',
]);

export function usageOf(body: GeminiBody): Usage {
  const u = body.usageMetadata ?? {};
  return {
    inputTokens: (u.promptTokenCount ?? 0) - (u.cachedContentTokenCount ?? 0),
    // Thinking is billed like output on the paid tier, so it is counted with the output.
    outputTokens: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0),
    cacheReadTokens: u.cachedContentTokenCount ?? 0,
    cacheWriteTokens: 0,
  };
}

// "37s" or "1.5s" -> milliseconds; null when Google gave no delay.
export function retryDelayMs(body: GeminiBody): number | null {
  for (const d of body.error?.details ?? []) {
    const m = d.retryDelay?.match(/^(\d+(?:\.\d+)?)s$/);
    if (m) return Math.ceil(Number(m[1]) * 1000);
  }
  return null;
}

// True when the 429 is about the DAILY quota (the quota id names the period, e.g.
// "GenerateRequestsPerDayPerProjectPerModel-FreeTier").
export function isDailyQuota(body: GeminiBody): boolean {
  return (body.error?.details ?? []).some((d) =>
    (d.violations ?? []).some((v) => /PerDay/i.test(v.quotaId ?? '')),
  );
}

// True when Google refuses the key itself, not the request: 401/403, or a 400 whose reason is
// API_KEY_INVALID or whose message is about the API key.
export function isKeyProblem(status: number, body: GeminiBody): boolean {
  if (status === 401 || status === 403) return true;
  if (status !== 400) return false;
  const reasons = (body.error?.details ?? []).map(
    (d) => (d as { reason?: string }).reason ?? '',
  );
  return (
    reasons.includes('API_KEY_INVALID') ||
    /api key/i.test(body.error?.message ?? '')
  );
}

// Turns one 200 answer into the reply run.ts understands.
export function replyOf(model: string, body: GeminiBody): ExtractReply {
  const usage = usageOf(body);
  const answeredBy = body.modelVersion ?? model;
  if (body.promptFeedback?.blockReason)
    return {
      kind: 'refusal',
      model: answeredBy,
      detail: `prompt blocked: ${body.promptFeedback.blockReason}`,
      usage,
    };
  const candidate = body.candidates?.[0];
  const finish = candidate?.finishReason ?? 'unknown';
  if (DECLINED.has(finish))
    return { kind: 'refusal', model: answeredBy, detail: finish, usage };
  // Thinking parts are the model's notes, not the answer.
  const text = (candidate?.content?.parts ?? [])
    .filter((p) => !p.thought)
    .map((p) => p.text ?? '')
    .join('');
  return {
    kind: 'answer',
    // Same words as Claude's, so run.ts needs no provider check.
    stopReason:
      finish === 'STOP'
        ? 'end_turn'
        : finish === 'MAX_TOKENS'
          ? 'max_tokens'
          : finish.toLowerCase(),
    model: answeredBy,
    text,
    usage,
  };
}

export function createGeminiClient(
  apiKey: string,
  options: GeminiOptions,
): ExtractClient {
  const doFetch = options.fetch ?? fetch;
  const sleep = options.sleep ?? realSleep;
  const now = options.now ?? Date.now;
  const gapMs = Math.ceil(60_000 / options.rpm);
  // When the next request may start. Shared by all jobs using this client, so the pace holds for
  // the whole worker, not per job.
  let nextStart = 0;

  async function paced(): Promise<void> {
    const t = now();
    const start = Math.max(t, nextStart);
    nextStart = start + gapMs;
    if (start > t) await sleep(start - t);
  }

  return {
    async extract({ model, system, user, schema, maxOutputTokens }) {
      const body = JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: schema ? z.toJSONSchema(schema) : RESPONSE_SCHEMA,
          maxOutputTokens: maxOutputTokens ?? MAX_OUTPUT_TOKENS,
        },
      });
      let busy = 0;
      let perMinute = 0;
      for (;;) {
        await paced();
        const res = await doFetch(`${ENDPOINT}/${model}:generateContent`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body,
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        const json = (await res.json().catch(() => ({}))) as GeminiBody;
        if (res.ok) return replyOf(model, json);

        const detail = `${res.status} ${json.error?.status ?? ''}: ${json.error?.message ?? 'no message'}`;
        // A refused key comes as 400 ("API key not valid"), 401 or 403. It is not a problem with
        // this program's request, so it must not be stored as a failed run (found in GM-66).
        if (isKeyProblem(res.status, json)) throw new ApiKeyError(detail);
        if (res.status === 400) return { kind: 'bad_request', detail };
        if (res.status === 429) {
          if (isDailyQuota(json)) throw new DailyQuotaError(detail);
          const waitMs = retryDelayMs(json) ?? 60_000;
          if (waitMs > MAX_WAIT_MS) throw new DailyQuotaError(detail);
          if (perMinute++ < MAX_MINUTE_RETRIES) {
            await sleep(waitMs);
            continue;
          }
        }
        if (
          (res.status === 503 || res.status === 500) &&
          busy < BUSY_WAITS_MS.length
        ) {
          await sleep(BUSY_WAITS_MS[busy++]);
          continue;
        }
        // Anything else (still busy after all waits, a server error): the job fails this attempt
        // and pg-boss tries again later. Nothing is stored for it.
        throw new Error(`Gemini API ${detail}`);
      }
    },
  };
}
