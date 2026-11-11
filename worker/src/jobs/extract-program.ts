import type { ExtractClient } from '../extract/claude.js';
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
}

// GM-31: Claude reads one program's stored pages (see extract/run.ts for the rules).
//
// Retries, in two places:
//   - an INVALID ANSWER is asked again once inside run.ts, then stored as a failed run. That is
//     an outcome, not an error, so the job completes and pg-boss does not run it again.
//   - a NETWORK or API problem (rate limit, overload) is first retried by the SDK; if it still
//     fails, the job throws and pg-boss tries again later, with growing pauses. Nothing is stored
//     for that attempt.
export function createExtractProgram(deps: ExtractProgramDeps): JobDefinition {
  return {
    name: EXTRACT_PROGRAM_QUEUE,
    queue: {
      policy: 'short',
      retryLimit: 3,
      retryDelay: 120,
      retryBackoff: true,
      // A long program can take several minutes (reading plus thinking).
      expireInSeconds: 30 * 60,
    },
    // Two programs at a time: enough to keep going, gentle on the API rate limits.
    work: { localConcurrency: 2 },
    async handler(job, log) {
      const { programId, force } = job.data as ExtractProgramPayload;
      const outcome = await extractProgram(deps, programId, { force });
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
