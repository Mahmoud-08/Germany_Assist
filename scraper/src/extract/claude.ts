import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { AnswerSchema } from './schema.js';

// The only file that talks to the Claude API. Everything else uses the `ExtractClient` interface,
// so the tests can put a fake in its place and never spend money or need a network.

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

export type ClaudeReply =
  | {
      kind: 'answer';
      // Why the model stopped: end_turn is normal; max_tokens means the answer was cut off.
      stopReason: string;
      // The model that answered (a server-side fallback may answer instead of the one asked).
      model: string;
      text: string;
      usage: Usage;
    }
  // The model declined (and so did the fallback). Not retried: the same input would decline again.
  | { kind: 'refusal'; model: string; detail: string; usage: Usage }
  // The API rejected the request itself (e.g. too long). Not retried either.
  | { kind: 'bad_request'; detail: string };

export interface ExtractClient {
  extract(request: {
    model: string;
    system: string;
    user: string;
  }): Promise<ClaudeReply>;
}

// Room for the adaptive thinking plus the JSON answer. Streaming is used, so a long request
// does not hit an HTTP timeout.
const MAX_TOKENS = 32_000;

export function createClaudeClient(apiKey: string): ExtractClient {
  // The SDK retries 429, 5xx and network errors itself (with backoff and Retry-After). What
  // still fails after that is thrown, and pg-boss retries the job later.
  const client = new Anthropic({ apiKey, maxRetries: 4 });
  return {
    async extract({ model, system, user }) {
      try {
        const message = await client.beta.messages
          .stream({
            model,
            max_tokens: MAX_TOKENS,
            // Thinking is always on for Opus 5.5 (adaptive); effort sets how hard it reads.
            // Reading German regulations closely is worth "high" (the model's default is medium).
            output_config: {
              effort: 'high',
              format: betaZodOutputFormat(AnswerSchema),
            },
            // If the model declines for a policy reason, the API retries on its default fallback
            // model inside the same call. Recommended for Opus 5.5 in the API guide.
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default',
            // The instructions are the same for every program: cached, so they are cheap after
            // the first request (cache reads cost a tenth or less).
            system: [
              {
                type: 'text',
                text: system,
                cache_control: { type: 'ephemeral' },
              },
            ],
            messages: [{ role: 'user', content: user }],
          })
          .finalMessage();

        const usage: Usage = {
          inputTokens: message.usage.input_tokens,
          outputTokens: message.usage.output_tokens,
          cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
          cacheWriteTokens: message.usage.cache_creation_input_tokens ?? 0,
        };
        if (message.stop_reason === 'refusal') {
          const d = message.stop_details;
          return {
            kind: 'refusal',
            model: message.model,
            detail: d
              ? `${d.category ?? 'no category'}: ${d.explanation ?? ''}`
              : 'refused',
            usage,
          };
        }
        const text = message.content
          .flatMap((block) => (block.type === 'text' ? [block.text] : []))
          .join('');
        return {
          kind: 'answer',
          stopReason: message.stop_reason ?? 'unknown',
          model: message.model,
          text,
          usage,
        };
      } catch (error) {
        if (error instanceof Anthropic.BadRequestError) {
          return { kind: 'bad_request', detail: error.message };
        }
        throw error;
      }
    },
  };
}

// US dollars per million tokens, from the Claude API price list (checked 2026-11-10 in the
// API reference; prices change, so verify on anthropic.com before relying on a total).
// Writing to the cache costs 1.25 times the input price.
const PRICES: Record<
  string,
  { input: number; output: number; cacheRead: number }
> = {
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.2 },
};

// Null when we hold no price for the model (the report then says the cost is unknown).
export function costUsd(model: string, usage: Usage): number | null {
  const price = PRICES[model];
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
