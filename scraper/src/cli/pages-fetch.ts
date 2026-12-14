// GM-67: fetches pages right here, in this process, without the worker (the worker would also start
// its hourly DAAD sync). Same fetch job as the worker: robots.txt, one request per website every
// 3 seconds, failure classes, hash per version, links followed two steps deep.
//
//   npm run pages:fetch -- --new                  program websites never fetched, and every page
//                                                 still waiting (e.g. programs DAAD added lately)
//   npm run pages:fetch -- --browser              pages that failed with needs_browser, again in Chrome
//   npm run pages:fetch -- --url https://...      one page (add --browser to use Chrome)
//   npm run pages:fetch -- --failure pdf_unreadable   pages that failed for this reason, again
//                                                 (add --browser to use Chrome)
//   add --limit N                                 only the first N pages to start from
//
// Safe to stop and run again: what is stored stays stored, and a page that has to wait for a retry
// stays "queued" in the database for the next run.
import '../env.js';
import pg from 'pg';
import { loadConfig } from '../config.js';
import { createFetchPage } from '../jobs/fetch-page.js';
import { createLogger } from '../log.js';
import { createBrowserFetch, type BrowserFetch } from '../pages/browser.js';
import { createRobotsChecker } from '../pages/robots.js';
import { createLocalRunner } from '../pages/run-local.js';
import { createStore, type EnqueueFilter } from '../pages/store.js';
import { FETCH_FAILURES, type FetchFailure } from '../pages/types.js';

interface Options {
  mode: 'new' | 'browser' | 'url' | 'failure';
  browser: boolean;
  failure?: FetchFailure;
  url?: string;
  limit?: number;
}

function parseArgs(argv: string[]): Options {
  let isNew = false;
  let browser = false;
  let url: string | undefined;
  let limit: number | undefined;
  let failure: FetchFailure | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--new') isNew = true;
    else if (arg === '--browser') browser = true;
    else if (arg === '--url') url = argv[++i];
    else if (arg === '--limit') limit = Number(argv[++i]);
    else if (arg === '--failure') {
      const value = argv[++i];
      if (!(FETCH_FAILURES as readonly string[]).includes(value))
        throw new Error(`--failure needs one of: ${FETCH_FAILURES.join(', ')}`);
      failure = value as FetchFailure;
    } else throw new Error(`unknown option ${arg}`);
  }
  if (limit !== undefined && !(limit > 0))
    throw new Error('--limit needs a number above 0');
  if (url !== undefined && !URL.canParse(url))
    throw new Error('--url needs a full address, https://...');
  if (isNew && (browser || url || failure))
    throw new Error('--new is plain fetching only; use it alone');
  if (url && failure) throw new Error('use --url or --failure, not both');
  const mode = url
    ? 'url'
    : failure
      ? 'failure'
      : isNew
        ? 'new'
        : browser
          ? 'browser'
          : null;
  if (!mode)
    throw new Error(
      'say what to fetch: --new, --browser, --failure X or --url X',
    );
  return { mode, browser, url, limit, failure };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const config = loadConfig(process.env);
  const pool = new pg.Pool({ connectionString: config.DATABASE_URL });
  const store = createStore(pool);
  const log = createLogger();
  let chrome: BrowserFetch | null = null;

  try {
    const filter: EnqueueFilter = { limit: options.limit };
    if (options.mode === 'new') {
      const urls = (await store.programUrls()).filter((u) => URL.canParse(u));
      const added = await store.ensurePages(urls);
      console.log(`program websites: ${urls.length} (${added} new rows)`);
    } else if (options.mode === 'browser') {
      filter.failure = 'needs_browser';
    } else if (options.mode === 'failure') {
      filter.failure = options.failure;
    } else {
      const parsed = new URL(options.url!);
      parsed.hash = '';
      filter.url = parsed.toString();
      filter.refetch = true;
      await store.ensurePages([filter.url]);
    }

    if (options.browser) chrome = await createBrowserFetch();
    const runner = createLocalRunner();
    const job = createFetchPage({
      store,
      robots: createRobotsChecker(),
      requeue: runner.requeue,
      enqueue: runner.add,
      fetchImpl: chrome?.fetch,
      origin: chrome ? 'browser' : 'fetch',
    });

    const pages = await store.claimForEnqueue(filter);
    for (const page of pages) await runner.add(page);
    console.log(
      `to fetch: ${pages.length}${chrome ? ' (in Chrome)' : ''}; linked pages found on the way are fetched too`,
    );
    const result = await runner.run(job, log, (n, page) =>
      console.log(`[${n}] ${page.url}`),
    );
    console.log(
      `done: ${result.handled} pages handled, ${result.leftForLater} left for the next run. See npm run pages:report.`,
    );
  } finally {
    await chrome?.close();
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
