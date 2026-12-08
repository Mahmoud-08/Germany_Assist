// Follows the requirement links of pages we already stored, without fetching anything again.
//
//   npm run pages:follow -- --dry-run         shows what it WOULD add (no changes, no network)
//   npm run pages:follow                      adds the pages and puts them on the queue
//   npm run pages:follow -- --limit 20        only the first 20 stored pages (a trial run)
//   npm run pages:follow -- --depth 1         only pages found by following links (0 = program websites)
//   npm run pages:follow -- --max-new 300     stops after about 300 new pages (a safety brake)
//
// Pages found this way are one level deeper (see follow.ts); a page at the last level is read but
// not followed. The worker (`npm run dev`) does the fetching, and every page it fetches follows its
// own links, so one run of this command plus the worker walks all the way down.
// Safe to run again: rows, links and queue entries are never doubled.
import 'dotenv/config';
import pg from 'pg';
import { loadConfig } from '../config.js';
import { createFetchPage } from '../jobs/fetch-page.js';
import { enqueuePage, FETCH_PAGE_QUEUE } from '../pages/enqueue.js';
import { followLinks, MAX_DEPTH } from '../pages/follow.js';
import { selectLinks, type ChosenLink } from '../pages/links.js';
import { createRobotsChecker } from '../pages/robots.js';
import { createStore } from '../pages/store.js';
import { createBoss, queueSettings } from '../queue.js';

interface Options {
  dryRun: boolean;
  limit?: number;
  // Only pages at this depth (0 = program websites, 1 = pages found from them).
  depth?: number;
  maxNew: number;
}

function parseArgs(argv: string[]): Options {
  const options: Options = { dryRun: false, maxNew: 5000 };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--limit') options.limit = Number(argv[++i]);
    else if (arg === '--depth') options.depth = Number(argv[++i]);
    else if (arg === '--max-new') options.maxNew = Number(argv[++i]);
    else throw new Error(`unknown option ${arg}`);
  }
  for (const [name, value] of [
    ['--limit', options.limit],
    ['--max-new', options.maxNew],
  ] as const) {
    if (value !== undefined && !(value > 0)) {
      throw new Error(`${name} needs a number above 0`);
    }
  }
  if (options.depth !== undefined && !(options.depth >= 0)) {
    throw new Error('--depth needs a number (0, 1 or 2)');
  }
  return options;
}

const hostOf = (href: string) => new URL(href).host;
const isPdf = (href: string) => /\.pdf(\?|$)/i.test(href);

// A fixed-seed shuffle, so the sample you read is the same every time you run the dry run.
function sample<T>(items: T[], n: number): T[] {
  let seed = 12345;
  const rand = () =>
    (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  return [...items]
    .map((item) => ({ item, key: rand() }))
    .sort((a, b) => a.key - b.key)
    .slice(0, n)
    .map((x) => x.item);
}

async function dryRun(
  store: ReturnType<typeof createStore>,
  options: Options,
): Promise<void> {
  const candidates = await store.followCandidates(MAX_DEPTH, options);
  const perPage = candidates.map((c) => ({
    page: c.page,
    chosen: selectLinks(c.links, c.finalUrl),
  }));
  const distinct = new Map<string, ChosenLink>();
  for (const { chosen } of perPage) {
    for (const link of chosen)
      if (!distinct.has(link.href)) distinct.set(link.href, link);
  }
  const known = new Set<string>();
  const urls = [...distinct.keys()];
  for (let i = 0; i < urls.length; i += 1000) {
    for (const u of await store.knownUrls(urls.slice(i, i + 1000)))
      known.add(u);
  }
  const fresh = urls.filter((u) => !known.has(u));
  const byHost = new Map<string, number>();
  for (const u of fresh)
    byHost.set(hostOf(u), (byHost.get(hostOf(u)) ?? 0) + 1);
  const hostsSorted = [...byHost.entries()].sort((a, b) => b[1] - a[1]);

  const withLinks = perPage.filter((p) => p.chosen.length > 0).length;
  const total = perPage.reduce((sum, p) => sum + p.chosen.length, 0);
  console.log(`DRY RUN: nothing is written, nothing is fetched.`);
  console.log(`stored pages looked at:      ${candidates.length}`);
  console.log(`  with at least one link:    ${withLinks}`);
  console.log(`  without any (left alone):  ${candidates.length - withLinks}`);
  console.log(`links chosen (with repeats): ${total}`);
  console.log(`distinct addresses:          ${urls.length}`);
  console.log(`  already known:             ${known.size}`);
  console.log(
    `  NEW:                       ${fresh.length} (${fresh.filter(isPdf).length} PDFs)`,
  );
  console.log(`hosts with new pages:        ${byHost.size}`);
  const biggest = hostsSorted[0]?.[1] ?? 0;
  const minutes = Math.ceil((Math.max(biggest, fresh.length / 5) * 3.5) / 60);
  console.log(
    `fetch time, at least:        about ${minutes} min (3 s per request, one at a time per host, 5 hosts at once)`,
  );
  console.log('\nbiggest hosts (new pages):');
  for (const [host, n] of hostsSorted.slice(0, 10))
    console.log(`  ${String(n).padStart(4)}  ${host}`);

  console.log(
    '\n40 random chosen links (score  matched keywords  |  link text  |  address):',
  );
  for (const l of sample([...distinct.values()], 40)) {
    console.log(
      `  ${String(l.score).padStart(2)}  ${l.matched.join(',')}  |  ${l.label.slice(0, 60)}  |  ${l.href}`,
    );
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const config = loadConfig(process.env);
  const pool = new pg.Pool({ connectionString: config.DATABASE_URL });
  const store = createStore(pool);
  try {
    if (options.dryRun) return await dryRun(store, options);

    // Like `pages:enqueue`: this process only sends jobs, then exits; the worker does the fetching.
    const boss = createBoss(config.DATABASE_URL);
    boss.on('error', (error) => console.error('pg-boss error', error.message));
    await boss.start();
    try {
      const fetcher = createFetchPage({
        store,
        robots: createRobotsChecker(),
        requeue: () => Promise.resolve(),
      });
      await boss.createQueue(FETCH_PAGE_QUEUE, queueSettings(fetcher));

      const candidates = await store.followCandidates(MAX_DEPTH, options);
      let newPages = 0;
      let newEdges = 0;
      let looked = 0;
      for (const { page, links, finalUrl } of candidates) {
        if (newPages >= options.maxNew) break;
        looked++;
        const result = await followLinks(
          { store, enqueue: (p) => enqueuePage(boss, p) },
          page,
          links,
          finalUrl,
        );
        newPages += result.newPages;
        newEdges += result.newEdges;
      }
      console.log(
        `stored pages looked at: ${looked} of ${candidates.length} | new pages: ${newPages} | new links: ${newEdges}` +
          (looked < candidates.length
            ? ` | stopped at --max-new ${options.maxNew}; run again to continue`
            : ''),
      );
    } finally {
      await boss.stop({ graceful: true });
    }
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
