import type pg from 'pg';
import type { PgBoss } from 'pg-boss';
import { enqueuePage } from '../pages/enqueue.js';
import { createRobotsChecker } from '../pages/robots.js';
import { createStore } from '../pages/store.js';
import { createFetchPage } from './fetch-page.js';
import { heartbeat } from './heartbeat.js';
import type { JobDefinition } from './types.js';

export interface JobContext {
  boss: Pick<PgBoss, 'send'>;
  pool: pg.Pool;
}

// Every job the worker knows. A job that needs the database or the queue gets them from here.
export function createJobs({ boss, pool }: JobContext): JobDefinition[] {
  const store = createStore(pool);
  return [
    heartbeat,
    createFetchPage({
      store,
      robots: createRobotsChecker(),
      requeue: async (page, delaySeconds) => {
        await enqueuePage(boss, page, delaySeconds);
      },
      enqueue: (page) => enqueuePage(boss, page),
    }),
  ];
}
