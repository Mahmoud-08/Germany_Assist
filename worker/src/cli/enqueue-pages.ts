// Puts the program websites on the queue for the worker to fetch.
//
//   npm run pages:enqueue                     every program website not fetched yet
//   npm run pages:enqueue -- --limit 20       only the first 20 (a trial run)
//   npm run pages:enqueue -- --url https://...   one page
//   npm run pages:enqueue -- --retry-failed   also the pages that failed for a temporary reason
//   npm run pages:enqueue -- --refetch        everything again (a deliberate re-fetch)
//
// Safe to run again at any time: pages already fetched are skipped, and a page already waiting in
// the queue is not queued twice. This command only fills the queue; `npm run dev` (the worker)
// does the fetching.
import 'dotenv/config';
import pg from 'pg';
import { loadConfig } from '../config.js';
import { enqueuePage, FETCH_PAGE_QUEUE } from '../pages/enqueue.js';
import { createStore, type EnqueueFilter } from '../pages/store.js';
import { createFetchPage } from '../jobs/fetch-page.js';
import { createBoss, queueSettings } from '../queue.js';
import { createRobotsChecker } from '../pages/robots.js';

function parseArgs(argv: string[]): EnqueueFilter {
  const filter: EnqueueFilter = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--limit') filter.limit = Number(argv[++i]);
    else if (arg === '--url') filter.url = argv[++i];
    else if (arg === '--refetch') filter.refetch = true;
    else if (arg === '--retry-failed') filter.retryFailed = true;
    else throw new Error(`unknown option ${arg}`);
  }
  if (filter.limit !== undefined && !(filter.limit > 0)) {
    throw new Error('--limit needs a number above 0');
  }
  return filter;
}

async function main() {
  const filter = parseArgs(process.argv.slice(2));
  const config = loadConfig(process.env);
  const pool = new pg.Pool({ connectionString: config.DATABASE_URL });
  const store = createStore(pool);
  // This process only sends jobs, then exits; the worker (npm run dev) does the fetching.
  const boss = createBoss(config.DATABASE_URL);
  boss.on('error', (error) => console.error('pg-boss error', error.message));
  await boss.start();

  try {
    // The queue must exist (with its policy) before the first send. Same settings the worker uses.
    const fetcher = createFetchPage({
      store,
      robots: createRobotsChecker(),
      requeue: () => Promise.resolve(),
    });
    await boss.createQueue(FETCH_PAGE_QUEUE, queueSettings(fetcher));

    let known = 0;
    let added = 0;
    if (filter.url) {
      // Same normalising as ensurePages, so --url finds the row it just created.
      const parsed = new URL(filter.url);
      parsed.hash = '';
      filter.url = parsed.toString();
      added = await store.ensurePages([filter.url]);
      known = 1;
    } else {
      const urls = await store.programUrls();
      const usable = urls.filter((u) => URL.canParse(u));
      known = usable.length;
      added = await store.ensurePages(usable);
      if (usable.length < urls.length) {
        console.log(`skipped ${urls.length - usable.length} unreadable URLs`);
      }
    }

    const pages = await store.claimForEnqueue(filter);
    let queued = 0;
    for (const page of pages) {
      if (await enqueuePage(boss, page)) queued++;
    }
    console.log(
      `program websites: ${known} (${added} new rows) | to fetch: ${pages.length} | newly queued: ${queued} | already waiting: ${pages.length - queued}`,
    );
  } finally {
    await boss.stop({ graceful: true });
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
