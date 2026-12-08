import type { Job, Queue, QueueOptions, WorkOptions } from 'pg-boss';
import type { Logger } from '../log.js';

// The queue settings a job may change. All but `policy` are ones pg-boss can also update on an
// existing queue, so editing them in code takes effect on the next start. `policy` can only be
// chosen when the queue is created (changing it later means a new queue name).
export type QueueSettings = Partial<Pick<Queue, 'policy'>> &
  Pick<
    QueueOptions,
    | 'retryLimit'
    | 'retryDelay'
    | 'retryBackoff'
    | 'expireInSeconds'
    | 'retentionSeconds'
    | 'deleteAfterSeconds'
  >;

// One kind of background job. A new job (GM-30: fetch a page) is one file that exports one of
// these, plus one line in jobs/index.ts. The runner in queue.ts never changes.
export interface JobDefinition {
  // Queue name in the database. Never rename it once jobs exist: queued jobs would be orphaned.
  name: string;
  // Throw to say "this attempt failed": pg-boss then retries with growing pauses. Return to say done.
  handler: (job: Job<object>, log: Logger) => Promise<void>;
  // Cron expression (5 fields, UTC). Leave out for jobs that other code puts on the queue.
  schedule?: string;
  // Overrides for this queue on top of DEFAULT_QUEUE_OPTIONS.
  queue?: QueueSettings;
  // How the worker takes jobs from the queue (how many at once, limits per group...). Passed to pg-boss `work`.
  work?: WorkOptions;
}
