import { DailyQuotaError, type ExtractClient } from '../extract/client.js';
import {
  EXTRACT_PROGRAM_QUEUE,
  type ExtractProgramPayload,
} from '../extract/enqueue.js';
import { extractProgram } from '../extract/run.js';
import type { ExtractStore } from '../extract/store.js';
import type { JobDefinition } from './types.js';

export interface ExtractProgramDeps {
  store: ExtractStore;
  client: ExtractClient;
  model: string;
  // GM-66: puts the program back on the queue, to start after `delaySeconds`.
  requeue?: (
    payload: ExtractProgramPayload,
    delaySeconds: number,
  ) => Promise<void>;
  now?: () => Date;
}

// The free tier's daily quota resets at midnight Pacific time (Google's rate-limit docs). Seconds
// from `now` until then, plus 5 minutes so we never start a hair too early. On the two days a year
// the clocks change, this can be an hour off; the job then simply waits for the next try.
export function secondsUntilQuotaReset(now: Date): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, Number(p.value)]),
  ) as { hour: number; minute: number; second: number };
  const passed = parts.hour * 3600 + parts.minute * 60 + parts.second;
  return 24 * 3600 - passed + 5 * 60;
}

// GM-31, provider-neutral since GM-66: the model reads one program's stored pages (see
// extract/run.ts for the rules).
//
// Retries, in three places:
//   - an INVALID ANSWER is asked again once inside run.ts, then stored as a failed run. That is
//     an outcome, not an error, so the job completes and pg-boss does not run it again.
//   - a NETWORK or API problem (busy, per-minute limit) is first retried by the client; if it
//     still fails, the job throws and pg-boss tries again later, with growing pauses. Nothing is
//     stored for that attempt.
//   - the DAILY free quota is used up: the program goes back on the queue for after the reset,
//     and the job ends without using a retry (GM-66).
export function createExtractProgram(deps: ExtractProgramDeps): JobDefinition {
  return {
    name: EXTRACT_PROGRAM_QUEUE,
    queue: {
      policy: 'short',
      // Free-tier models are often busy for a while: more tries than for the paid API.
      retryLimit: 6,
      retryDelay: 120,
      retryBackoff: true,
      // A long program can take several minutes (reading plus thinking, plus waits when busy).
      expireInSeconds: 30 * 60,
    },
    // Two programs at a time; the client's pacer keeps the whole worker under EXTRACT_RPM.
    work: { localConcurrency: 2 },
    async handler(job, log) {
      const payload = job.data as ExtractProgramPayload;
      const { programId, force } = payload;
      let outcome;
      try {
        outcome = await extractProgram(deps, programId, { force });
      } catch (error) {
        if (error instanceof DailyQuotaError && deps.requeue) {
          const delay = secondsUntilQuotaReset(deps.now?.() ?? new Date());
          await deps.requeue(payload, delay);
          log.warn(
            'daily free quota used up: program queued for after the reset',
            {
              programId,
              startsInMinutes: Math.round(delay / 60),
            },
          );
          return;
        }
        throw error;
      }
      if (outcome.kind === 'succeeded' || outcome.kind === 'failed') {
        const data = {
          programId,
          facts: outcome.facts,
          dropped: outcome.dropped,
          costUsd: Number(outcome.costUsd.toFixed(4)),
          ...(outcome.error ? { error: outcome.error } : {}),
        };
        if (outcome.kind === 'succeeded') log.info('extracted', data);
        else log.warn('extraction failed', data);
      } else {
        log.info(`extraction not run: ${outcome.kind}`, { programId });
      }
    },
  };
}
