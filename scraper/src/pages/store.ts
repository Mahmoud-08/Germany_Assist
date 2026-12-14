import { randomUUID } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import type pg from 'pg';
import type { PageLink } from './extract.js';
import { websiteOf } from './overrides.js';
import type { FetchFailure } from './types.js';

// All SQL for the page tables lives here. The tables are defined in app/api/prisma/schema.prisma (the
// api owns the schema and the migrations); the worker only reads and writes them with plain SQL,
// so it needs no Prisma client. If a column is renamed in the schema, the integration tests fail.
//
// Timestamps in those tables are "timestamp without time zone" holding UTC, so we let the database
// write them (`now() at time zone 'utc'`) instead of sending a JS Date, which pg would convert
// to the computer's local time.
const NOW_UTC = "(now() at time zone 'utc')";

export interface PageRow {
  id: string;
  url: string;
  host: string;
  status: 'queued' | 'fetched' | 'failed';
  failure: FetchFailure | null;
  attempts: number;
  // 0 = a program website, 1 and 2 = reached by following links (see Page.depth in the schema).
  depth: number;
}

export interface NewVersion {
  contentHash: string;
  title: string | null;
  text: string;
  links: PageLink[];
  contentType: string;
  httpStatus: number;
  // The bytes as fetched (HTML or PDF); kept gzip-compressed in raw_gzip.
  rawBody: Buffer;
  finalUrl: string;
  // GM-67: how we got it. Left out: a plain fetch.
  origin?: PageOrigin;
}

// Same words as the PageOrigin enum in app/api/prisma/schema.prisma.
export type PageOrigin = 'fetch' | 'browser' | 'manual';

export interface EnqueueFilter {
  url?: string;
  // GM-67: only pages that failed for this reason (e.g. needs_browser for the Chrome run).
  failure?: FetchFailure;
  limit?: number;
  // Also take pages that were fetched before (a deliberate re-fetch).
  refetch?: boolean;
  // Also take pages that failed for a temporary reason.
  retryFailed?: boolean;
}

// A page we know, with its stored links, for the command that follows links without fetching.
export interface FollowCandidate {
  page: PageRow;
  links: PageLink[];
  // Where the page really is after redirects (a bit.ly address lands on the university). Links are
  // judged against this, not against the address we stored.
  finalUrl: string;
}

export interface LinkedPage {
  page: PageRow;
  // False when the page row existed already (another program, or an earlier run, found it first).
  created: boolean;
}

export interface Report {
  byStatus: Record<string, number>;
  // Page counts per depth and status, e.g. { 0: { fetched: 669 }, 1: { queued: 40 } }.
  byDepth: Record<number, Record<string, number>>;
  // Distinct PDFs we hold a stored version of.
  pdfsStored: number;
  stuck: {
    url: string;
    failure: FetchFailure;
    detail: string | null;
    attempts: number;
  }[];
}

const PAGE_COLUMNS = 'id, url, host, status, failure, attempts, depth';

// A #fragment only scrolls the browser, the server sends the same page: drop it.
function withoutFragment(raw: string): URL {
  const parsed = new URL(raw);
  parsed.hash = '';
  return parsed;
}

// The address a page row has for this URL (no #fragment, normalized by the URL parser, e.g. a
// bare host gets a trailing "/"). Null for something that is not a URL. Used to find a
// program's website row from the address DAAD gives (GM-31).
export function pageUrl(raw: string): string | null {
  try {
    return withoutFragment(raw).toString();
  } catch {
    return null;
  }
}

export function createStore(pool: pg.Pool) {
  // Creates a row for each URL that has none yet, and lowers the depth of one that has (a page found
  // at depth 2 and later also found at depth 1 is a depth-1 page). Safe to repeat.
  // `xmax = 0` is how Postgres tells an insert from an update.
  async function upsertPages(
    urls: string[],
    depth: number,
  ): Promise<LinkedPage[]> {
    const result: LinkedPage[] = [];
    for (const raw of urls) {
      const parsed = withoutFragment(raw);
      const { rows } = await pool.query<PageRow & { created: boolean }>(
        `insert into page (id, url, host, depth) values ($1, $2, $3, $4)
         on conflict (url) do update set depth = least(page.depth, excluded.depth)
         returning ${PAGE_COLUMNS}, (xmax = 0) as created`,
        [randomUUID(), parsed.toString(), parsed.host, depth],
      );
      const { created, ...page } = rows[0];
      result.push({ page, created });
    }
    return result;
  }

  return {
    // Every distinct program website we know about.
    async programUrls(): Promise<string[]> {
      const { rows } = await pool.query<{
        daad_ref: string | null;
        official_url: string | null;
      }>('select daad_ref, official_url from program');
      // GM-68: an override replaces a dead DAAD address (data/website-overrides.json).
      const urls = rows
        .map((r) => websiteOf(r.daad_ref, r.official_url))
        .filter((u): u is string => u !== null);
      return [...new Set(urls)].sort();
    },

    // Program websites: a row for each URL that has none yet (depth 0). Safe to repeat. Returns how
    // many are new.
    async ensurePages(urls: string[]): Promise<number> {
      const pages = await upsertPages(urls, 0);
      return pages.filter((p) => p.created).length;
    },

    // Pages found by following links, at the given depth.
    ensureLinkedPages: upsertPages,

    // Records "from linked to each of these", with the link text and score. Safe to repeat (a
    // changed score or text is updated). Returns how many edges are new.
    async addLinks(
      fromPageId: string,
      links: { toPageId: string; label: string; score: number }[],
    ): Promise<number> {
      if (links.length === 0) return 0;
      const { rows } = await pool.query<{ created: boolean }>(
        `insert into page_link (id, from_page_id, to_page_id, label, score)
         select * from unnest($1::uuid[], $2::uuid[], $3::uuid[], $4::text[], $5::int[])
         on conflict (from_page_id, to_page_id) do update set label = excluded.label, score = excluded.score
         returning (xmax = 0) as created`,
        [
          links.map(() => randomUUID()),
          links.map(() => fromPageId),
          links.map((l) => l.toPageId),
          links.map((l) => l.label),
          links.map((l) => l.score),
        ],
      );
      return rows.filter((r) => r.created).length;
    },

    // Fetched pages (below `maxDepth`) with the links of their latest stored version: what the
    // follow command reads. No network. PDFs have no links, so they never show up with any.
    async followCandidates(
      maxDepth: number,
      options: { limit?: number; depth?: number } = {},
    ): Promise<FollowCandidate[]> {
      const params: unknown[] = [maxDepth];
      let extra = '';
      if (options.depth !== undefined) {
        params.push(options.depth);
        extra += ` and p.depth = $${params.length}`;
      }
      let limit = '';
      if (options.limit) {
        params.push(options.limit);
        limit = ` limit $${params.length}`;
      }
      const { rows } = await pool.query<
        PageRow & { links: PageLink[]; final_url: string | null }
      >(
        `select p.id, p.url, p.host, p.status, p.failure, p.attempts, p.depth, p.final_url, v.links
         from page p
         join lateral (
           select links from page_version where page_id = p.id order by last_seen_at desc limit 1
         ) v on true
         where p.status = 'fetched' and p.depth < $1${extra}
         order by p.created_at, p.id${limit}`,
        params,
      );
      return rows.map(({ links, final_url, ...page }) => ({
        page,
        links,
        finalUrl: final_url ?? page.url,
      }));
    },

    // Which of these addresses already have a page row (for the dry run of `pages:follow`).
    async knownUrls(urls: string[]): Promise<Set<string>> {
      const { rows } = await pool.query<{ url: string }>(
        'select url from page where url = any($1::text[])',
        [urls],
      );
      return new Set(rows.map((r) => r.url));
    },

    async getByUrl(url: string): Promise<PageRow | null> {
      const { rows } = await pool.query<PageRow>(
        `select ${PAGE_COLUMNS} from page where url = $1`,
        [url],
      );
      return rows[0] ?? null;
    },

    async getById(id: string): Promise<PageRow | null> {
      const { rows } = await pool.query<PageRow>(
        `select ${PAGE_COLUMNS} from page where id = $1`,
        [id],
      );
      return rows[0] ?? null;
    },

    // GM-67: the website page of a program, by DAAD number or program id. The row is created if
    // the program's website was never fetched. Null when there is no such program or no website.
    async programWebsitePage(ref: string): Promise<PageRow | null> {
      const { rows } = await pool.query<{
        daad_ref: string | null;
        official_url: string | null;
      }>(
        `select daad_ref, official_url from program
         where daad_ref = $1 or id::text = $1 limit 1`,
        [ref],
      );
      const raw = rows[0]
        ? websiteOf(rows[0].daad_ref, rows[0].official_url)
        : null;
      const url = raw ? pageUrl(raw) : null;
      if (!url) return null;
      const [linked] = await upsertPages([url], 0);
      return linked.page;
    },

    async markAttempt(id: string): Promise<void> {
      await pool.query(
        `update page set attempts = attempts + 1, last_attempt_at = ${NOW_UTC} where id = $1`,
        [id],
      );
    },

    // Saves what we read. The unique (page_id, content_hash) makes a duplicate impossible: the same
    // text again only moves last_seen_at. `xmax = 0` is how Postgres tells an insert from an update.
    // If we crash between the two statements the page stays "queued" and is fetched again, which
    // is harmless for the same reason. Returns true when this text is a new version.
    // `failed` is for a scanned PDF: the file is kept (so it can be read as images later), but the
    // page counts as failed, not fetched. Both happen in the same statement.
    async saveVersion(
      pageId: string,
      v: NewVersion,
      failed?: { failure: FetchFailure; detail: string },
    ): Promise<boolean> {
      const { rows } = await pool.query<{ created: boolean }>(
        `insert into page_version
           (id, page_id, content_hash, title, text, links, content_type, http_status, raw_gzip, fetched_at, last_seen_at, origin)
         values ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, ${NOW_UTC}, ${NOW_UTC}, $10::"PageOrigin")
         on conflict (page_id, content_hash) do update set last_seen_at = ${NOW_UTC}
         returning (xmax = 0) as created`,
        [
          randomUUID(),
          pageId,
          v.contentHash,
          v.title,
          v.text,
          JSON.stringify(v.links),
          v.contentType,
          v.httpStatus,
          gzipSync(v.rawBody),
          v.origin ?? 'fetch',
        ],
      );
      await pool.query(
        `update page set status = $3::"PageStatus", failure = $4::"FetchFailure", failure_detail = $5,
           last_fetched_at = ${NOW_UTC}, final_url = $2 where id = $1`,
        [
          pageId,
          v.finalUrl,
          failed ? 'failed' : 'fetched',
          failed?.failure ?? null,
          failed?.detail ?? null,
        ],
      );
      return rows[0].created;
    },

    // A temporary failure that will be tried again: stays "queued", the reason is visible.
    async markRetry(id: string, detail: string): Promise<void> {
      await pool.query(
        `update page set status = 'queued', failure = 'temporary', failure_detail = $2 where id = $1`,
        [id, detail],
      );
    },

    async markFailed(
      id: string,
      failure: FetchFailure,
      detail: string,
    ): Promise<void> {
      await pool.query(
        `update page set status = 'failed', failure = $2::"FetchFailure", failure_detail = $3 where id = $1`,
        [id, failure, detail],
      );
    },

    // The pages a run of `pages:enqueue` should put on the queue. Pages that were failed or fetched
    // are reset to "queued" first (attempts back to 0), so the queue and the table agree.
    async claimForEnqueue(filter: EnqueueFilter): Promise<PageRow[]> {
      const params: unknown[] = [];
      const conditions: string[] = [];
      if (filter.failure) {
        params.push(filter.failure);
        conditions.push(
          `status = 'failed' and failure = $${params.length}::"FetchFailure"`,
        );
      } else if (filter.refetch) {
        conditions.push('true');
      } else if (filter.retryFailed) {
        conditions.push("(status = 'queued' or failure = 'temporary')");
      } else {
        conditions.push("status = 'queued'");
      }
      if (filter.url) {
        params.push(filter.url);
        conditions.push(`url = $${params.length}`);
      }
      let limit = '';
      if (filter.limit) {
        params.push(filter.limit);
        limit = ` limit $${params.length}`;
      }
      const { rows } = await pool.query<PageRow>(
        `update page set
           attempts = case when status = 'queued' then attempts else 0 end,
           status = 'queued', failure = null, failure_detail = null
         where id in (
           select id from page where ${conditions.join(' and ')} order by created_at, id${limit}
         )
         returning ${PAGE_COLUMNS}`,
        params,
      );
      return rows;
    },

    async report(): Promise<Report> {
      const counts = await pool.query<{ status: string; n: string }>(
        'select status::text, count(*) as n from page group by status',
      );
      const stuck = await pool.query<{
        url: string;
        failure: FetchFailure;
        detail: string | null;
        attempts: number;
      }>(
        `select url, failure::text as failure, failure_detail as detail, attempts
         from page where status = 'failed' order by failure, host, url`,
      );
      const depths = await pool.query<{
        depth: number;
        status: string;
        n: string;
      }>(
        'select depth, status::text, count(*) as n from page group by depth, status order by depth',
      );
      const byDepth: Report['byDepth'] = {};
      for (const r of depths.rows) {
        (byDepth[r.depth] ??= {})[r.status] = Number(r.n);
      }
      const pdfs = await pool.query<{ n: string }>(
        "select count(distinct page_id) as n from page_version where content_type = 'application/pdf'",
      );
      return {
        byStatus: Object.fromEntries(
          counts.rows.map((r) => [r.status, Number(r.n)]),
        ),
        byDepth,
        pdfsStored: Number(pdfs.rows[0].n),
        stuck: stuck.rows,
      };
    },
  };
}

export type PageStore = ReturnType<typeof createStore>;
