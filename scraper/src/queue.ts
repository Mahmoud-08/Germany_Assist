import { PgBoss, type Job } from 'pg-boss';
import type { JobDefinition, QueueSettings } from './jobs/types.js';
import type { Logger } from './log.js';

// What a failed job gets unless its definition says otherwise: up to 5 more tries, waiting about
// 30 s, 1 min, 2 min, 4 min... (exponential, with random jitter added by pg-boss), and a job that
// hangs is failed after 10 minutes. These are the "never give up, but slow down" basics from the
// GM-29/30 must-haves; per-site pacing and failure classes come with GM-30.
export const DEFAULT_QUEUE_SETTINGS: QueueSettings = {
  retryLimit: 5,
  retryDelay: 30,
  retryBackoff: true,
  expireInSeconds: 600,
};

// The settings a job's queue gets: the defaults, then the job's own overrides.
export function queueSettings(def: JobDefinition): QueueSettings {
  return { ...DEFAULT_QUEUE_SETTINGS, ...def.queue };
}

// The pg-boss methods the runner uses. Naming them lets tests pass a fake instead of a database.
export type BossLike = Pick<
  PgBoss,
  'createQueue' | 'updateQueue' | 'work' | 'schedule'
>;

export function createBoss(databaseUrl: string, schema?: string): PgBoss {
  return new PgBoss({ connectionString: databaseUrl, schema });
}

// Wraps a job's handler so every attempt is logged and a failure is rethrown. Rethrowing is what
// tells pg-boss "this attempt failed, retry later"; swallowing the error would mark it done.
function runJob(def: JobDefinition, log: Logger) {
  return async (batch: Job<object>[]) => {
    for (const job of batch) {
      try {
        await def.handler(job, log);
      } catch (error) {
        log.error('job failed', {
          queue: def.name,
          jobId: job.id,
          attempt: job.retryCount + 1,
          error: error instanceof Error ? error.message : String(error),
        });
        throw error;
      }
    }
  };
}

// Safe to run on every start: queues are created if missing and their settings are brought in line
// with the code, and a schedule is stored once per queue name (calling schedule again replaces it,
// it never adds a second one). Jobs already waiting in the database are picked up as they are,
// which is why a crash or restart loses nothing.
export async function registerJobs(
  boss: BossLike,
  jobs: JobDefinition[],
  log: Logger,
): Promise<void> {
  for (const def of jobs) {
    const settings = queueSettings(def);
    // A queue's policy is fixed at creation, so updateQueue gets everything except it.
    const updatable = { ...settings };
    delete updatable.policy;
    await boss.createQueue(def.name, settings);
    await boss.updateQueue(def.name, updatable);
    await boss.work(def.name, def.work ?? {}, runJob(def, log));
    if (def.schedule) {
      await boss.schedule(def.name, def.schedule);
    }
    log.info('job registered', {
      queue: def.name,
      schedule: def.schedule ?? null,
    });
  }
}
