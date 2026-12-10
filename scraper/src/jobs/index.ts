import type pg from 'pg';
import type { PgBoss } from 'pg-boss';
import type { ExtractClient } from '../extract/client.js';
import { enqueueExtraction } from '../extract/enqueue.js';
import { createExtractStore } from '../extract/store.js';
import { enqueuePage } from '../pages/enqueue.js';
import { createRobotsChecker } from '../pages/robots.js';
import { createStore } from '../pages/store.js';
import { createExtractProgram } from './extract-program.js';
import {
  createDaadSyncDue,
  readLastRuns,
  runApiScript,
} from './daad-sync-due.js';
import { createFetchPage } from './fetch-page.js';
import type { JobDefinition } from './types.js';

export interface JobContext {
  boss: Pick<PgBoss, 'send'>;
  pool: pg.Pool;
  // GM-31 (provider since GM-66: EXTRACT_PROVIDER). Without it (no API key) the extraction job is not registered: its queued jobs simply
  // wait until the worker starts with a key.
  extract?: { client: ExtractClient; model: string };
}

// Every job the worker knows. A job that needs the database or the queue gets them from here.
export function createJobs({
  boss,
  pool,
  extract,
}: JobContext): JobDefinition[] {
  const store = createStore(pool);
  const jobs: JobDefinition[] = [
    // GM-28d: replaces the heartbeat test job as the scheduled job.
    createDaadSyncDue({
      lastRuns: () => readLastRuns(pool),
      runScript: runApiScript,
    }),
    createFetchPage({
      store,
      robots: createRobotsChecker(),
      requeue: async (page, delaySeconds) => {
        await enqueuePage(boss, page, delaySeconds);
      },
      enqueue: (page) => enqueuePage(boss, page),
    }),
  ];
  if (extract) {
    jobs.push(
      createExtractProgram({
        store: createExtractStore(pool),
        client: extract.client,
        model: extract.model,
        // GM-66: after the free tier's daily reset.
        requeue: async (payload, delaySeconds) => {
          await enqueueExtraction(boss, payload, delaySeconds);
        },
      }),
    );
  }
  return jobs;
}
