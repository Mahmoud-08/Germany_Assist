// The contract between the extraction and whichever model reads the pages (GM-66). Everything else
// (run.ts, the job, the tests) uses only `ExtractClient`, so the provider is a setting: Gemini
// (gemini.ts, free tier, the default) or Claude (claude.ts, paid, GM-31). Tests put a fake here and
// never need a network or a key.

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

export type ExtractReply =
  | {
      kind: 'answer';
      // Why the model stopped: 'end_turn' is normal; 'max_tokens' means the answer was cut off.
      stopReason: string;
      // The model that answered (it may report a more exact version than the one asked for).
      model: string;
      text: string;
      usage: Usage;
    }
  // The model declined (safety block). Not retried: the same input would decline again.
  | { kind: 'refusal'; model: string; detail: string; usage: Usage }
  // The API rejected the request itself (e.g. too long, schema refused). Not retried either.
  | { kind: 'bad_request'; detail: string };

export interface ExtractClient {
  extract(request: {
    model: string;
    system: string;
    user: string;
  }): Promise<ExtractReply>;
}

// Thrown when the provider's quota for TODAY is used up (Gemini free tier). The job does not burn
// its retries on it: it puts the program back on the queue for after the daily reset (GM-66).
export class DailyQuotaError extends Error {
  constructor(detail: string) {
    super(`daily quota used up: ${detail}`);
    this.name = 'DailyQuotaError';
  }
}

// Thrown when the provider refuses the KEY itself (invalid, revoked, wrong project). Nothing is
// stored for it, and the batch run stops at once: every program would fail the same way.
export class ApiKeyError extends Error {
  constructor(detail: string) {
    super(`the API key was refused: ${detail}`);
    this.name = 'ApiKeyError';
  }
}

// US dollars per million tokens, from the Claude API price list (checked 2026-11-10 in the API
// reference; prices change, so verify on anthropic.com before relying on a total). Writing to the
// cache costs 1.25 times the input price.
const CLAUDE_PRICES: Record<
  string,
  { input: number; output: number; cacheRead: number }
> = {
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.2 },
};

// Gemini runs on the free tier only (owner's rule: never billing), so it costs nothing.
// Null when we hold no price for the model (the report then says the cost is unknown).
export function costUsd(model: string, usage: Usage): number | null {
  // Groq lanes (GM-68) run on its free tier too.
  if (model.startsWith('gemini-') || model.startsWith('groq/')) return 0;
  const price = CLAUDE_PRICES[model];
  if (!price) return null;
  return (
    (usage.inputTokens * price.input +
      usage.cacheWriteTokens * price.input * 1.25 +
      usage.cacheReadTokens * price.cacheRead +
      usage.outputTokens * price.output) /
    1_000_000
  );
}

export function addUsage(a: Usage, b: Usage): Usage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
    cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens,
  };
}

export const NO_USAGE: Usage = {
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
};
