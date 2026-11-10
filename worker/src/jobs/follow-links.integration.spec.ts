// Runs against the real Docker database (local only), with a tiny web server on a random local
// port playing "the university website". The site is a small tree: a program page (depth 0) links
// to an admission page and PDFs (depth 1), the admission page links further (depth 2), and some
// links must NOT be followed (module handbook, another domain, a third level).
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import pg from 'pg';
import type { PgBoss } from 'pg-boss';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createLogger } from '../log.js';
import { enqueuePage } from '../pages/enqueue.js';
import { followLinks, MAX_DEPTH } from '../pages/follow.js';
import { selectLinks } from '../pages/links.js';
import { makePdf } from '../pages/make-pdf.testing.js';
import { PAGE_BREAK } from '../pages/pdf.js';
import { createRobotsChecker } from '../pages/robots.js';
import { createStore } from '../pages/store.js';
import { createBoss, registerJobs } from '../queue.js';
import { createFetchPage } from './fetch-page.js';

const dbUrl = process.env.DATABASE_URL!;
const schema = `pgboss_test_${randomBytes(4).toString('hex')}_follow`;
const silent = createLogger(() => undefined);

// One sentence per line: a PDF line wider than the page is cut off by the reader, like a real one.
const sentence = 'The programme teaches distributed systems.';
const filler = Array(8).fill(sentence).join('\n');
const hits = new Map<string, number>();
let port = 0;

// 127.0.0.1 is "the university"; 127.0.0.2 reaches the same server but is another domain.
const own = (path: string) => `http://127.0.0.1:${port}${path}`;
const other = (path: string) => `http://127.0.0.2:${port}${path}`;
const a = (href: string, label: string) => `<a href="${href}">${label}</a>`;
const page = (title: string, links: string[]) =>
  `<html><head><title>${title}</title></head><body><nav>${a('/news', 'News')}</nav><main><h1>${title}</h1><p>${filler}</p>${links.join(' ')}</main></body></html>`;

const textPdf = makePdf([
  `Admission regulations. ${filler}`,
  `Language certificate: IELTS 6.5. ${filler}`,
]);
const scannedPdf = makePdf(['', '']);

const server = http.createServer((req, res) => {
  const path = req.url ?? '/';
  hits.set(path, (hits.get(path) ?? 0) + 1);
  const send = (body: string | Buffer, type: string, status = 200) => {
    res.writeHead(status, { 'content-type': type });
    res.end(body);
  };
  const html = (body: string) => send(body, 'text/html; charset=utf-8');
  const pdf = (body: Buffer) => send(body, 'application/pdf');

  switch (path) {
    case '/robots.txt':
      return send('User-agent: *\nAllow: /', 'text/plain');
    case '/prog':
      return html(
        page('Programme', [
          a('/admission', 'Admission requirements'),
          a('/files/spo.pdf', 'Study and examination regulations (PDF)'),
          a('/files/scan.pdf', 'Admission regulations scan'),
          a('/files/modulhandbuch.pdf', 'Module handbook'),
          a(other('/external/admission'), 'Admission at another university'),
          a('mailto:admission@example.org', 'Admission e-mail'),
        ]),
      );
    case '/admission':
      return html(
        page('Admission', [
          a('/files/language.pdf', 'Language certificate requirements'),
          a('/deep', 'Application details'),
        ]),
      );
    case '/deep':
      return html(
        page('Deep', [a('/level3', 'Admission requirements, third level')]),
      );
    case '/files/spo.pdf':
    case '/files/language.pdf':
    case '/files/modulhandbuch.pdf':
      return pdf(textPdf);
    case '/files/scan.pdf':
      return pdf(scannedPdf);
    case '/external/admission':
    case '/level3':
      return html(page('Should not be fetched', []));
    default:
      return send('nothing', 'text/html', 404);
  }
});

let host: string;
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

const pageRow = async (path: string) => {
  const { rows } = await pool.query(
    `select status::text, failure::text, failure_detail, depth, content_type
     from page p left join lateral (
       select content_type from page_version where page_id = p.id limit 1
     ) v on true where p.url = $1`,
    [own(path)],
  );
  return rows[0] as
    | {
        status: string;
        failure: string | null;
        failure_detail: string | null;
        depth: number;
        content_type: string | null;
      }
    | undefined;
};

const count = async (sql: string) =>
  Number((await pool.query<{ n: string }>(sql, [host])).rows[0].n);
const pages = () => count('select count(*) as n from page where host = $1');
const edges = () =>
  count(
    `select count(*) as n from page_link l join page p on p.id = l.from_page_id where p.host = $1`,
  );
const versions = () =>
  count(
    `select count(*) as n from page_version v join page p on p.id = v.page_id where p.host = $1`,
  );
const waiting = () =>
  count(`select count(*) as n from page where host = $1 and status = 'queued'`);

// Everything the job decided: more than one page exists and none is waiting any more.
async function settled(expectedPages: number) {
  await waitFor(async () =>
    (await pages()) === expectedPages && (await waiting()) === 0
      ? true
      : undefined,
  );
}

describe('following requirement links against a real database', () => {
  beforeAll(async () => {
    expect(
      dbUrl,
      'DATABASE_URL missing: copy .env.example to .env',
    ).toBeTruthy();
    await new Promise<void>((r) => server.listen(0, '0.0.0.0', r));
    port = (server.address() as AddressInfo).port;
    host = `127.0.0.1:${port}`;

    pool = new pg.Pool({ connectionString: dbUrl });
    store = createStore(pool);
    boss = createBoss(dbUrl, schema);
    boss.on('error', () => undefined);
    await boss.start();
    const job = createFetchPage({
      store,
      robots: createRobotsChecker(),
      requeue: async (p, delay) => void (await enqueuePage(boss, p, delay)),
      enqueue: (p) => enqueuePage(boss, p),
      gapMs: 0,
    });
    await registerJobs(boss, [job], silent);
  });

  afterAll(async () => {
    await boss.stop({ graceful: true });
    server.close();
    // Deleting the pages also deletes their versions and links (on delete cascade).
    // Both "domains" of the test server: 127.0.0.1 (the university) and 127.0.0.2 (the other one).
    await pool.query('delete from page where host = any($1::text[])', [
      [host, `127.0.0.2:${port}`],
    ]);
    await pool.query(`drop schema if exists ${schema} cascade`);
    await pool.end();
  });

  it('walks two levels down, reads PDFs, and ignores what it should', async () => {
    await store.ensurePages([own('/prog')]);
    const [root] = await store.claimForEnqueue({ url: own('/prog') });
    await enqueuePage(boss, root);
    // prog, admission, spo.pdf, scan.pdf, language.pdf, deep
    await settled(6);

    expect(await pageRow('/prog')).toMatchObject({
      status: 'fetched',
      depth: 0,
    });
    expect(await pageRow('/admission')).toMatchObject({
      status: 'fetched',
      depth: 1,
    });
    expect(await pageRow('/files/spo.pdf')).toMatchObject({
      status: 'fetched',
      failure: null,
      failure_detail: null,
      depth: 1,
      content_type: 'application/pdf',
    });
    expect(await pageRow('/files/language.pdf')).toMatchObject({
      status: 'fetched',
      depth: 2,
    });
    expect(await pageRow('/deep')).toMatchObject({
      status: 'fetched',
      depth: 2,
    });

    // The PDF text is stored with a page break between the two pages.
    const { rows } = await pool.query<{ text: string }>(
      `select v.text from page_version v join page p on p.id = v.page_id where p.url = $1`,
      [own('/files/spo.pdf')],
    );
    expect(rows[0].text.split(PAGE_BREAK)).toHaveLength(2);
    expect(rows[0].text).toContain('Admission regulations.');

    // The scan: file kept (a version exists), page counted as failed, with its own class.
    expect(await pageRow('/files/scan.pdf')).toMatchObject({
      status: 'failed',
      failure: 'pdf_no_text',
      content_type: 'application/pdf',
    });

    // Never fetched and never even given a row: module handbook, another domain, the third level.
    for (const path of [
      '/files/modulhandbuch.pdf',
      '/external/admission',
      '/level3',
    ]) {
      expect(hits.get(path), path).toBeUndefined();
    }
    expect(await pageRow('/files/modulhandbuch.pdf')).toBeUndefined();
    expect(await pageRow('/level3')).toBeUndefined();

    // prog -> admission, spo, scan; admission -> language, deep.
    expect(await edges()).toBe(5);
  });

  it('adds nothing when everything is run again (rows, links, versions)', async () => {
    const before = {
      pages: await pages(),
      edges: await edges(),
      versions: await versions(),
    };

    // The command path: follow the links of every stored page again.
    for (const { page, links } of await store.followCandidates(MAX_DEPTH)) {
      if (page.host !== host) continue;
      const result = await followLinks(
        { store, enqueue: (p) => enqueuePage(boss, p) },
        page,
        links,
      );
      expect(result.newPages).toBe(0);
      expect(result.newEdges).toBe(0);
    }
    // The job path: fetch the program page again.
    const [root] = await store.claimForEnqueue({
      url: own('/prog'),
      refetch: true,
    });
    await enqueuePage(boss, root);
    await waitFor(async () =>
      (await pageRow('/prog'))?.status === 'fetched' && (await waiting()) === 0
        ? true
        : undefined,
    );
    await new Promise((r) => setTimeout(r, 500));

    expect(await pages()).toBe(before.pages);
    expect(await edges()).toBe(before.edges);
    expect(await versions()).toBe(before.versions);
  });

  it('judges links against the page a redirect landed on (a bit.ly address)', async () => {
    // Stored under the "other" domain, but the server sent us to the university.
    const [{ page: short }] = await store.ensureLinkedPages(
      [other('/short')],
      0,
    );
    const links = [
      { href: own('/admission'), label: 'Admission requirements' },
    ];
    await store.saveVersion(short.id, {
      contentHash: 'redirect-test',
      title: null,
      text: 'x',
      links,
      contentType: 'text/html',
      httpStatus: 200,
      rawBody: Buffer.from('x'),
      finalUrl: own('/prog'),
    });
    const found = (await store.followCandidates(MAX_DEPTH, { depth: 0 })).find(
      (c) => c.page.id === short.id,
    );
    expect(found?.finalUrl).toBe(own('/prog'));
    // Against the stored address the link looks like another domain and is dropped: the old bug.
    expect(selectLinks(links, short.url)).toHaveLength(0);
    expect(selectLinks(links, found!.finalUrl)).toHaveLength(1);
  });

  it('lowers the depth when a page is found a shorter way', async () => {
    const [found] = await store.ensureLinkedPages([own('/lower')], 2);
    expect(found.created).toBe(true);
    const [again] = await store.ensureLinkedPages([own('/lower')], 1);
    expect(again.created).toBe(false);
    expect(again.page.depth).toBe(1);
    const [later] = await store.ensureLinkedPages([own('/lower')], 2);
    expect(later.page.depth).toBe(1);
  });
});
