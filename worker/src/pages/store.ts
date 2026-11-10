import { randomUUID } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import type pg from 'pg';
import type { PageLink } from './extract.js';
import type { FetchFailure } from './types.js';

// All SQL for the page tables lives here. The tables are defined in api/prisma/schema.prisma (the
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
}

export interface NewVersion {
  contentHash: string;
  title: string | null;
  text: string;
  links: PageLink[];
  contentType: string;
  httpStatus: number;
  rawHtml: Buffer;
  finalUrl: string;
}

export interface EnqueueFilter {
  url?: string;
  limit?: number;
  // Also take pages that were fetched before (a deliberate re-fetch).
  refetch?: boolean;
  // Also take pages that failed for a temporary reason.
  retryFailed?: boolean;
}

export interface Report {
  byStatus: Record<string, number>;
  stuck: {
    url: string;
    failure: FetchFailure;
    detail: string | null;
    attempts: number;
  }[];
}

export function createStore(pool: pg.Pool) {
  return {
    // Every distinct program website we know about.
    async programUrls(): Promise<string[]> {
      const { rows } = await pool.query<{ official_url: string }>(
        'select distinct official_url from program where official_url is not null order by official_url',
      );
      return rows.map((r) => r.official_url);
    },

    // Creates a row for each URL that has none yet. Safe to repeat. Returns how many are new.
    // A #fragment is dropped first: it only scrolls the browser, the server sends the same page.
    async ensurePages(urls: string[]): Promise<number> {
      let created = 0;
      for (const raw of urls) {
        const parsed = new URL(raw);
        parsed.hash = '';
        const { rowCount } = await pool.query(
          `insert into page (id, url, host) values ($1, $2, $3)
           on conflict (url) do nothing`,
          [randomUUID(), parsed.toString(), parsed.host],
        );
        created += rowCount ?? 0;
      }
      return created;
    },

    async getByUrl(url: string): Promise<PageRow | null> {
      const { rows } = await pool.query<PageRow>(
        'select id, url, host, status, failure, attempts from page where url = $1',
        [url],
      );
      return rows[0] ?? null;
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
    async saveVersion(pageId: string, v: NewVersion): Promise<boolean> {
      const { rows } = await pool.query<{ created: boolean }>(
        `insert into page_version
           (id, page_id, content_hash, title, text, links, content_type, http_status, raw_gzip, fetched_at, last_seen_at)
         values ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, ${NOW_UTC}, ${NOW_UTC})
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
          gzipSync(v.rawHtml),
        ],
      );
      await pool.query(
        `update page set status = 'fetched', failure = null, failure_detail = null,
           last_fetched_at = ${NOW_UTC}, final_url = $2 where id = $1`,
        [pageId, v.finalUrl],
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
      if (filter.refetch) {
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
         returning id, url, host, status, failure, attempts`,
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
      return {
        byStatus: Object.fromEntries(
          counts.rows.map((r) => [r.status, Number(r.n)]),
        ),
        stuck: stuck.rows,
      };
    },
  };
}

export type PageStore = ReturnType<typeof createStore>;
