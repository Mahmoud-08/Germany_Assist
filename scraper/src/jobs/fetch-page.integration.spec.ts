// Runs against the real Docker database (local only; see vitest.integration.config.ts) with a tiny
// web server on a random local port playing "the university website". Every run uses its own
// throw-away pg-boss schema; the page rows it creates are deleted at the end (by host).
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import pg from 'pg';
import type { PgBoss } from 'pg-boss';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createLogger } from '../log.js';
import { enqueuePage, FETCH_PAGE_QUEUE } from '../pages/enqueue.js';
import { createRobotsChecker } from '../pages/robots.js';
import { createStore } from '../pages/store.js';
import { createBoss, queueSettings, registerJobs } from '../queue.js';
import { createFetchPage } from './fetch-page.js';

const dbUrl = process.env.DATABASE_URL!;
const suffix = randomBytes(4).toString('hex');
const schemas = [`pgboss_test_${suffix}`, `pgboss_test_${suffix}_b`];
const silent = createLogger(() => undefined);

const text = (word: string) =>
  `<html><head><title>T</title></head><body><main><p>${word} ${'The programme teaches distributed systems. '.repeat(8)}</p></main>`;

// What the fake website does. Tests change these between requests.
const site = {
  word: 'first',
  scriptToken: 0,
  hits: new Map<string, number>(),
  limitedAnswered: false,
  slowInFlight: 0,
  slowMax: 0,
};

const server = http.createServer((req, res) => {
  const path = req.url ?? '/';
  site.hits.set(path, (site.hits.get(path) ?? 0) + 1);
  const html = (body: string, status = 200) => {
    res.writeHead(status, { 'content-type': 'text/html; charset=utf-8' });
    res.end(body);
  };
  if (path === '/robots.txt') {
    res.writeHead(200, { 'content-type': 'text/plain' });
    return void res.end('User-agent: *\nDisallow: /secret');
  }
  if (path === '/page') {
    // A script whose content changes on every request, like a session token.
    return html(
      `${text(site.word)}<script>var t=${++site.scriptToken}</script>`,
    );
  }
  if (path === '/gone') return html('not here', 404);
  if (path === '/secret') return html(text('secret'));
  if (path === '/limited') {
    if (!site.limitedAnswered) {
      site.limitedAnswered = true;
      res.writeHead(429, { 'retry-after': '1' });
      return void res.end();
    }
    return html(text('after the limit'));
  }
  if (path.startsWith('/slow/')) {
    site.slowInFlight++;
    site.slowMax = Math.max(site.slowMax, site.slowInFlight);
    return void setTimeout(() => {
      site.slowInFlight--;
      html(text(path));
    }, 300);
  }
  return html('nothing', 404);
});

let host: string;
let base: string;
let pool: pg.Pool;
let boss: PgBoss;
let store: ReturnType<typeof createStore>;

async function waitFor<T>(read: () => Promise<T | undefined>, ms = 30_000) {
  const end = Date.now() + ms;
  for (;;) {
    const value = await read();
    if (value !== undefined) return value;
    if (Date.now() > end) throw new Error('timed out waiting');
    await new Promise((r) => setTimeout(r, 200));
  }
}

// Queue one page and wait until the job has decided about it (no longer "queued").
async function run(path: string, options: { refetch?: boolean } = {}) {
  const url = `${base}${path}`;
  await store.ensurePages([url]);
  const [page] = await store.claimForEnqueue({ url, ...options });
  await enqueuePage(boss, page);
  return waitFor(async () => {
    const row = await store.getByUrl(url);
    return row && row.status !== 'queued' ? row : undefined;
  });
}

async function versions(path: string) {
  const { rows } = await pool.query<{ n: string }>(
    `select count(*) as n from page_version v join page p on p.id = v.page_id where p.url = $1`,
    [`${base}${path}`],
  );
  return Number(rows[0].n);
}

describe('fetching pages against a real database', () => {
  beforeAll(async () => {
    expect(
      dbUrl,
      'DATABASE_URL missing: copy .env.example to .env',
    ).toBeTruthy();
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const { port } = server.address() as AddressInfo;
    host = `127.0.0.1:${port}`;
    base = `http://${host}`;

    pool = new pg.Pool({ connectionString: dbUrl });
    store = createStore(pool);
    boss = createBoss(dbUrl, schemas[0]);
    boss.on('error', () => undefined);
    await boss.start();
    const job = createFetchPage({
      store,
      robots: createRobotsChecker(),
      requeue: async (page, delay) =>
        void (await enqueuePage(boss, page, delay)),
      gapMs: 0,
      backoff: (_attempt, retryAfterMs) => retryAfterMs ?? 1000,
    });
    await registerJobs(boss, [job], silent);
  });

  afterAll(async () => {
    await boss.stop({ graceful: true });
    server.close();
    await pool.query('delete from page where host = $1', [host]);
    for (const schema of schemas) {
      await pool.query(`drop schema if exists ${schema} cascade`);
    }
    await pool.end();
  });

  it('does not create a second version for an unchanged page (the Done-when)', async () => {
    const first = await run('/page');
    expect(first.status).toBe('fetched');
    expect(await versions('/page')).toBe(1);

    // Same page again. The script token in the HTML changed, the text did not.
    await run('/page', { refetch: true });
    expect(await versions('/page')).toBe(1);
    expect(site.hits.get('/page')).toBe(2);

    // The text itself changes: now there are two versions.
    site.word = 'second';
    await run('/page', { refetch: true });
    expect(await versions('/page')).toBe(2);
  });

  it('marks a missing page not_found after one request, without retrying', async () => {
    const row = await run('/gone');
    expect(row).toMatchObject({ status: 'failed', failure: 'not_found' });
    expect(site.hits.get('/gone')).toBe(1);
  });

  it('waits for Retry-After after a 429 and then fetches the page', async () => {
    const row = await run('/limited');
    expect(row.status).toBe('fetched');
    expect(site.hits.get('/limited')).toBe(2);
    expect(row.attempts).toBe(2);
  });

  it('never requests a page that robots.txt forbids', async () => {
    const row = await run('/secret');
    expect(row).toMatchObject({
      status: 'failed',
      failure: 'robots_disallowed',
    });
    expect(site.hits.get('/secret')).toBeUndefined();
  });

  it('keeps pages of the same website one at a time', async () => {
    const paths = ['/slow/1', '/slow/2', '/slow/3', '/slow/4'];
    await Promise.all(paths.map((p) => run(p)));
    expect(site.slowMax).toBe(1);
    for (const p of paths) expect(await versions(p)).toBe(1);
  });

  it('treats a URL with a #fragment as the same page', async () => {
    expect(await store.ensurePages([`${base}/frag#top`])).toBe(1);
    expect(
      await store.ensurePages([`${base}/frag#other`, `${base}/frag`]),
    ).toBe(0);
    expect(await store.getByUrl(`${base}/frag`)).not.toBeNull();
  });

  it('queues a page only once while it is waiting', async () => {
    const lonely = createBoss(dbUrl, schemas[1]);
    lonely.on('error', () => undefined);
    await lonely.start();
    const def = createFetchPage({
      store,
      robots: createRobotsChecker(),
      requeue: () => Promise.resolve(),
    });
    await lonely.createQueue(FETCH_PAGE_QUEUE, queueSettings(def));
    const page = { url: `${base}/page`, host };
    expect(await enqueuePage(lonely, page)).toBe(true);
    expect(await enqueuePage(lonely, page)).toBe(false);
    await lonely.stop({ graceful: true });
  });
});
