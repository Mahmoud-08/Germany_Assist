import type { Job } from 'pg-boss';
import type { Logger } from '../log.js';
import type { JobDefinition } from '../jobs/types.js';
import type { PageRow } from './store.js';

// GM-67: runs the fetch job (jobs/fetch-page.ts) in THIS process, without the worker. The worker
// would also start its hourly DAAD sync, which a page fetch must never trigger.
//
// The job is the same; only the queue is different: a list in memory. A link the job follows is
// added to the list (it is already a row in the database). A page the job puts back ("try again in
// N seconds") is tried again in this run if the wait is short, otherwise it stays "queued" in the
// database and the next run takes it. So a crash or Ctrl+C loses nothing: run the command again.

export interface LocalRunOptions {
  // Longest wait for a retry we sit out in this run; longer waits are left for the next run.
  maxWaitSeconds?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export interface LocalRunResult {
  handled: number;
  // Pages whose retry was due too late for this run: still "queued" in the database.
  leftForLater: number;
}

interface Item {
  page: PageRow;
  dueAt: number;
}

// The two hooks the job needs (requeue, enqueue), backed by the in-memory list, plus `run`.
export function createLocalRunner(options: LocalRunOptions = {}) {
  const {
    maxWaitSeconds = 120,
    sleep = (ms) => new Promise<void>((r) => setTimeout(r, ms)),
    now = () => Date.now(),
  } = options;
  const items: Item[] = [];
  const seen = new Set<string>();
  let leftForLater = 0;

  function add(page: PageRow): Promise<void> {
    if (!seen.has(page.url)) {
      seen.add(page.url);
      items.push({ page, dueAt: 0 });
    }
    return Promise.resolve();
  }

  function requeue(page: PageRow, delaySeconds: number): Promise<void> {
    if (delaySeconds > maxWaitSeconds) leftForLater++;
    else items.push({ page, dueAt: now() + delaySeconds * 1000 });
    return Promise.resolve();
  }

  async function run(
    job: JobDefinition,
    log: Logger,
    onEach?: (n: number, page: PageRow) => void,
  ): Promise<LocalRunResult> {
    let handled = 0;
    while (items.length > 0) {
      items.sort((a, b) => a.dueAt - b.dueAt);
      const next = items.shift()!;
      const wait = next.dueAt - now();
      if (wait > 0) await sleep(wait);
      handled++;
      onEach?.(handled, next.page);
      // The fetch job reads only `data.url`; the rest of a pg-boss job is not needed here.
      await job.handler(
        { id: `local-${handled}`, data: { url: next.page.url } } as Job<object>,
        log,
      );
    }
    return { handled, leftForLater };
  }

  return { add, requeue, run };
}
