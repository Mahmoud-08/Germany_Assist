import type { Logger } from '../log.js';
import { waitBeforeRetryMs } from '../pages/classify.js';
import { FETCH_PAGE_QUEUE, type FetchPagePayload } from '../pages/enqueue.js';
import {
  contentHash,
  extractPage,
  MIN_TEXT_CHARS,
  type PageLink,
} from '../pages/extract.js';
import { followLinks } from '../pages/follow.js';
import { fetchPage, type FetchLike } from '../pages/http.js';
import { NEXT_ACTION } from '../pages/next-actions.js';
import { extractPdf, pdfTextLength } from '../pages/pdf.js';
import type { RobotsChecker } from '../pages/robots.js';
import type { PageRow, PageStore } from '../pages/store.js';
import {
  FailureError,
  type Failure,
  type FetchOutcome,
} from '../pages/types.js';
import type { JobDefinition } from './types.js';

export interface FetchPageDeps {
  store: PageStore;
  robots: RobotsChecker;
  // Puts a page back on the queue, `delaySeconds` from now.
  requeue: (page: PageRow, delaySeconds: number) => Promise<void>;
  // Puts a newly found page on the queue. Without it the job does not follow links at all.
  enqueue?: (page: PageRow) => Promise<unknown>;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  // Pause after each request, while the job still holds its website's slot, so one site never
  // gets requests closer together than this.
  gapMs?: number;
  // Temporary failures (429, 503, timeouts) are re-queued this many times, then marked failed.
  maxTemporaryAttempts?: number;
  // How long to wait before try number `attempt`. Tests shorten it; the real one is waitBeforeRetryMs.
  backoff?: (attempt: number, retryAfterMs?: number) => number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  // GM-67: recorded on every stored version; 'browser' when fetchImpl is the Chrome fetch.
  origin?: 'fetch' | 'browser';
}

const DEFAULT_GAP_MS = 3000;
const DEFAULT_MAX_TEMPORARY = 8;

// Reads the body with the charset the server announced (many German sites still send latin-1).
function decode(body: Buffer, contentType: string): string {
  const charset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(charset).decode(body);
  } catch {
    return new TextDecoder('utf-8').decode(body);
  }
}

export function createFetchPage(deps: FetchPageDeps): JobDefinition {
  const {
    store,
    robots,
    requeue,
    enqueue,
    fetchImpl,
    timeoutMs,
    gapMs = DEFAULT_GAP_MS,
    maxTemporaryAttempts = DEFAULT_MAX_TEMPORARY,
    backoff = waitBeforeRetryMs,
    now = () => Date.now(),
    sleep = (ms) => new Promise<void>((r) => setTimeout(r, ms)),
    origin = 'fetch',
  } = deps;

  // Sites that told us to slow down (429, 503): host -> time before which we do not ask again.
  // Kept in memory only: after a restart the first request finds out again, which is cheap.
  const pausedUntil = new Map<string, number>();

  async function fail(
    page: PageRow,
    attempt: number,
    f: Failure,
    log: Logger,
  ): Promise<void> {
    if (f.failure === 'temporary' && attempt < maxTemporaryAttempts) {
      const waitMs = backoff(attempt, f.retryAfterMs);
      if (f.pauseHost) pausedUntil.set(page.host, now() + waitMs);
      await store.markRetry(page.id, f.detail);
      await requeue(page, Math.ceil(waitMs / 1000));
      log.warn('page will be tried again', {
        url: page.url,
        detail: f.detail,
        attempt,
        waitSeconds: Math.ceil(waitMs / 1000),
      });
      return;
    }
    const detail =
      f.failure === 'temporary'
        ? `${f.detail}; gave up after ${attempt} tries`
        : f.detail;
    await store.markFailed(page.id, f.failure, detail);
    log.warn('page failed', {
      url: page.url,
      failure: f.failure,
      detail,
      nextAction: NEXT_ACTION[f.failure],
    });
  }

  async function fetchAndStore(page: PageRow, log: Logger): Promise<void> {
    await store.markAttempt(page.id);
    const attempt = page.attempts + 1;

    let outcome: FetchOutcome;
    try {
      outcome = (await robots.isAllowed(page.url))
        ? await fetchPage(page.url, fetchImpl, timeoutMs)
        : {
            ok: false,
            failure: 'robots_disallowed',
            detail: 'robots.txt disallows this path',
          };
    } catch (error) {
      // Only the robots reader throws this; anything else is a real bug and goes to pg-boss.
      if (!(error instanceof FailureError)) throw error;
      outcome = { ok: false, ...error.failure };
    }
    if (!outcome.ok) return fail(page, attempt, outcome, log);

    if (outcome.kind === 'pdf') return storePdf(page, attempt, outcome, log);

    const html = decode(outcome.body, outcome.contentType);
    const extracted = extractPage(html, outcome.finalUrl);
    if (extracted.text.length < MIN_TEXT_CHARS) {
      return fail(
        page,
        attempt,
        {
          failure: 'needs_browser',
          detail: `only ${extracted.text.length} characters of text`,
        },
        log,
      );
    }

    const isNew = await store.saveVersion(page.id, {
      contentHash: contentHash(extracted.text),
      title: extracted.title,
      text: extracted.text,
      links: extracted.links,
      contentType: outcome.contentType,
      httpStatus: outcome.status,
      rawBody: outcome.body,
      finalUrl: outcome.finalUrl,
      origin,
    });
    log.info(isNew ? 'page stored (new version)' : 'page unchanged', {
      url: page.url,
      chars: extracted.text.length,
    });
    await follow(page, extracted.links, outcome.finalUrl, log);
  }

  // A PDF is read like a page: text out, stored as a version. It has no links to follow. A scan
  // (no text layer) keeps the file but counts as failed, so it shows on the stuck list.
  async function storePdf(
    page: PageRow,
    attempt: number,
    outcome: Extract<FetchOutcome, { ok: true }>,
    log: Logger,
  ): Promise<void> {
    const pdf = await extractPdf(outcome.body);
    if (!pdf.ok) return fail(page, attempt, pdf, log);

    const chars = pdfTextLength(pdf.text);
    const scanned = chars < MIN_TEXT_CHARS;
    const isNew = await store.saveVersion(
      page.id,
      {
        contentHash: contentHash(pdf.text),
        title: null,
        text: pdf.text,
        links: [],
        // Some servers send PDFs as a generic download; what we hold is a PDF.
        contentType: 'application/pdf',
        httpStatus: outcome.status,
        rawBody: outcome.body,
        finalUrl: outcome.finalUrl,
        origin,
      },
      scanned
        ? {
            failure: 'pdf_no_text',
            detail: `${pdf.pages} pages, only ${chars} characters of text`,
          }
        : undefined,
    );
    if (scanned) {
      log.warn('page failed', {
        url: page.url,
        failure: 'pdf_no_text',
        detail: `${pdf.pages} pages, only ${chars} characters of text`,
        nextAction: NEXT_ACTION.pdf_no_text,
      });
      return;
    }
    log.info(isNew ? 'pdf stored (new version)' : 'pdf unchanged', {
      url: page.url,
      pages: pdf.pages,
      chars,
    });
  }

  // After a good fetch: queue the requirement-looking links of this page (see follow.ts). Does
  // nothing when the job was built without `enqueue` (tests of plain fetching).
  async function follow(
    page: PageRow,
    links: PageLink[],
    baseUrl: string,
    log: Logger,
  ): Promise<void> {
    if (!enqueue) return;
    const result = await followLinks({ store, enqueue }, page, links, baseUrl);
    if (result.chosen > 0) {
      log.info('links followed', { url: page.url, ...result });
    }
  }

  return {
    name: FETCH_PAGE_QUEUE,
    // "short": one waiting job per page. Retries are ours (see `fail`); pg-boss's own retry only
    // covers real bugs, such as the database being down.
    queue: { policy: 'short' },
    // 5 websites at the same time, but never two requests to one website. The limit is counted in
    // this process (local), not in the database: with several pollers the database count races
    // (each sees zero active jobs and all take one; the integration test showed 4 at once).
    // This is exact as long as one worker process runs; a second process needs a different answer.
    work: { localConcurrency: 5, localGroupConcurrency: 1 },
    handler: async (job, log) => {
      const { url } = job.data as FetchPagePayload;
      const page = await store.getByUrl(url);
      if (!page) {
        // A stale job for a row that no longer exists: nothing to do, and retrying cannot help.
        log.warn('no page row for this job, dropped', { url });
        return;
      }

      const resumeAt = pausedUntil.get(page.host) ?? 0;
      if (resumeAt > now()) {
        await requeue(page, Math.ceil((resumeAt - now()) / 1000));
        log.info('website is paused, page put back', { url });
        return;
      }
      try {
        await fetchAndStore(page, log);
      } finally {
        await sleep(gapMs);
      }
    },
  };
}
