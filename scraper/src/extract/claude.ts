import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { ExtractClient, Usage } from './client.js';
import { AnswerSchema } from './schema.js';

// The only file that talks to the Claude API (GM-31, paid). Since GM-66 the default provider is
// Gemini's free tier (gemini.ts); this one is kept as an option (EXTRACT_PROVIDER=claude). The
// shared types live in client.ts.

// Room for the adaptive thinking plus the JSON answer. Streaming is used, so a long request
// does not hit an HTTP timeout.
const MAX_TOKENS = 32_000;

export function createClaudeClient(apiKey: string): ExtractClient {
  // The SDK retries 429, 5xx and network errors itself (with backoff and Retry-After). What
  // still fails after that is thrown, and pg-boss retries the job later.
  const client = new Anthropic({ apiKey, maxRetries: 4 });
  return {
    async extract({ model, system, user, schema }) {
      try {
        const message = await client.beta.messages
          .stream({
            model,
            max_tokens: MAX_TOKENS,
            // Thinking is always on for Opus 5.5 (adaptive); effort sets how hard it reads.
            // Reading German regulations closely is worth "high" (the model's default is medium).
            output_config: {
              effort: 'high',
              format: betaZodOutputFormat(schema ?? AnswerSchema),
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
