import type pg from 'pg';
import { NEXT_ACTION } from '../pages/next-actions.js';
import { websiteOf } from '../pages/overrides.js';
import { pageUrl } from '../pages/store.js';
import type { FetchFailure } from '../pages/types.js';

// GM-67: where each program stands, from the database alone (so it is right after a crash or a
// re-run: nothing is kept in memory or in a file between runs). One row per program, with the
// one thing to do next. `npm run programs:status` writes it as CSV.

export type Stage =
  | 'no_website' // DAAD gives no program website
  | 'not_fetched' // the website page was never fetched, or waits for a retry
  | 'drop_waiting' // a person saved the page into _inbox/drop/, not stored yet
  | 'website_failed' // the website page could not be fetched
  | 'ready' // pages stored, not read with the current prompt yet
  | 'extract_failed' // the last run with the current prompt failed
  | 'extracted_old_prompt' // read, but only with an older prompt
  | 'extracted'; // read with the current prompt

export interface ProgramRow {
  programId: string;
  daadRef: string | null;
  name: string;
  university: string;
  officialUrl: string | null;
  websitePageId: string | null;
  websiteStatus: 'queued' | 'fetched' | 'failed' | null;
  websiteFailure: FetchFailure | null;
  websiteDetail: string | null;
  // Pages with stored text the extraction can read (website plus two link steps).
  pagesWithText: number;
  // Pages on the way that failed (for failed-pages.csv and the manual drop).
  pagesFailed: number;
  // Newest run with the current prompt, and whether any older prompt succeeded.
  currentRun: { status: 'succeeded' | 'failed'; error: string | null } | null;
  succeededOlder: boolean;
}

export interface ProgramStatus {
  stage: Stage;
  reason: string;
  nextAction: string;
}

// The order matters: a later step is only looked at when the earlier ones are fine.
export function programStage(
  row: ProgramRow,
  dropWaiting: boolean,
): ProgramStatus {
  if (!row.officialUrl)
    return {
      stage: 'no_website',
      reason: 'DAAD gives no program website',
      nextAction:
        'Find the program page on the university site and add its address',
    };
  if (dropWaiting)
    return {
      stage: 'drop_waiting',
      reason: 'a saved page is waiting in _inbox/drop/',
      nextAction: 'npm run pages:drop',
    };
  if (row.websiteStatus === 'failed' && row.pagesWithText === 0)
    return {
      stage: 'website_failed',
      reason: `${row.websiteFailure}: ${row.websiteDetail ?? ''}`.trim(),
      nextAction: row.websiteFailure
        ? NEXT_ACTION[row.websiteFailure]
        : 'Look at the page by hand',
    };
  if (row.websiteStatus !== 'fetched' && row.pagesWithText === 0)
    return {
      stage: 'not_fetched',
      reason:
        row.websiteStatus === 'queued'
          ? 'waiting to be fetched'
          : 'never fetched',
      nextAction: 'npm run pages:fetch -- --new',
    };
  if (row.currentRun?.status === 'succeeded')
    return {
      stage: 'extracted',
      reason: `${row.pagesWithText} pages read`,
      nextAction: 'none',
    };
  if (row.currentRun?.status === 'failed')
    return {
      stage: 'extract_failed',
      reason: row.currentRun.error ?? 'failed',
      nextAction: 'npm run extract:run (failed runs are tried again)',
    };
  if (row.succeededOlder)
    return {
      stage: 'extracted_old_prompt',
      reason: 'read with an older prompt only',
      nextAction: 'npm run extract:run',
    };
  return {
    stage: 'ready',
    reason: `${row.pagesWithText} pages with text`,
    nextAction: 'npm run extract:run',
  };
}

// Every program with its website page, pages reached, and runs. One query per part, joined here.
export async function loadProgramRows(
  pool: pg.Pool,
  promptVersion: number,
): Promise<ProgramRow[]> {
  const programs = await pool.query<{
    id: string;
    daad_ref: string | null;
    name: string;
    university: string;
    official_url: string | null;
  }>(
    `select pr.id, pr.daad_ref, pr.name, u.name as university, pr.official_url
     from program pr join university u on u.id = pr.university_id
     where pr.delisted_at is null
     order by u.name, pr.name`,
  );
  // GM-68: an override replaces a dead DAAD address (data/website-overrides.json).
  const siteOf = (p: (typeof programs.rows)[number]) =>
    websiteOf(p.daad_ref, p.official_url);
  // Website page rows, by their normalized address (see pageUrl).
  const urls = programs.rows
    .map((p) => {
      const site = siteOf(p);
      return site ? pageUrl(site) : null;
    })
    .filter((u): u is string => u !== null);
  const pages = await pool.query<{
    url: string;
    id: string;
    status: ProgramRow['websiteStatus'];
    failure: FetchFailure | null;
    failure_detail: string | null;
    with_text: string;
    failed: string;
  }>(
    `with roots as (select id, url, status::text, failure::text, failure_detail
                    from page where url = any($1::text[])),
     reach as (
       select r.id as root, r.id as page_id from roots r
       union
       select r.id, l1.to_page_id from roots r join page_link l1 on l1.from_page_id = r.id
       union
       select r.id, l2.to_page_id from roots r
         join page_link l1 on l1.from_page_id = r.id
         join page_link l2 on l2.from_page_id = l1.to_page_id
     )
     select r.url, r.id, r.status, r.failure, r.failure_detail,
       (select count(distinct x.page_id) from reach x
          where x.root = r.id and exists (select 1 from page_version v where v.page_id = x.page_id)) as with_text,
       (select count(distinct x.page_id) from reach x join page p on p.id = x.page_id
          where x.root = r.id and p.status = 'failed') as failed
     from roots r`,
    [urls],
  );
  const byUrl = new Map(pages.rows.map((p) => [p.url, p]));
  const runs = await pool.query<{
    program_id: string;
    status: 'succeeded' | 'failed';
    error: string | null;
    current: boolean;
  }>(
    `select distinct on (program_id, prompt_version = $1) program_id, status::text, error,
       prompt_version = $1 as current
     from extraction
     order by program_id, prompt_version = $1, (status = 'succeeded') desc, created_at desc`,
    [promptVersion],
  );
  const current = new Map<string, ProgramRow['currentRun']>();
  const older = new Set<string>();
  for (const r of runs.rows) {
    if (r.current)
      current.set(r.program_id, { status: r.status, error: r.error });
    else if (r.status === 'succeeded') older.add(r.program_id);
  }

  return programs.rows.map((p) => {
    const site = siteOf(p);
    const page = site ? byUrl.get(pageUrl(site) ?? '') : undefined;
    return {
      programId: p.id,
      daadRef: p.daad_ref,
      name: p.name,
      university: p.university,
      officialUrl: site,
      websitePageId: page?.id ?? null,
      websiteStatus: page?.status ?? null,
      websiteFailure: page?.failure ?? null,
      websiteDetail: page?.failure_detail ?? null,
      pagesWithText: Number(page?.with_text ?? 0),
      pagesFailed: Number(page?.failed ?? 0),
      currentRun: current.get(p.id) ?? null,
      succeededOlder: older.has(p.id),
    };
  });
}

// Failed pages on the way of each program (website plus two link steps), for the manual drop:
// the page id is the file name to save it under.
export interface FailedPage {
  programId: string;
  pageId: string;
  url: string;
  depth: number;
  failure: FetchFailure;
  detail: string | null;
}

export async function loadFailedPages(
  pool: pg.Pool,
  programs: ProgramRow[],
): Promise<FailedPage[]> {
  const roots = programs.filter((p) => p.websitePageId);
  const { rows } = await pool.query<{
    program_id: string;
    page_id: string;
    url: string;
    depth: number;
    failure: FetchFailure;
    detail: string | null;
  }>(
    `with roots as (
       select * from unnest($1::uuid[], $2::uuid[]) as r(program_id, root)
     ),
     reach as (
       select program_id, root as page_id from roots
       union
       select r.program_id, l1.to_page_id from roots r join page_link l1 on l1.from_page_id = r.root
       union
       select r.program_id, l2.to_page_id from roots r
         join page_link l1 on l1.from_page_id = r.root
         join page_link l2 on l2.from_page_id = l1.to_page_id
     )
     select x.program_id, p.id as page_id, p.url, p.depth, p.failure::text as failure,
       p.failure_detail as detail
     from reach x join page p on p.id = x.page_id
     where p.status = 'failed'
     order by x.program_id, p.depth, p.url`,
    [roots.map((p) => p.programId), roots.map((p) => p.websitePageId)],
  );
  return rows.map((r) => ({
    programId: r.program_id,
    pageId: r.page_id,
    url: r.url,
    depth: r.depth,
    failure: r.failure,
    detail: r.detail,
  }));
}

// RFC 4180: a field with a comma, quote or line break is quoted, quotes doubled.
export function toCsv(
  header: string[],
  rows: (string | number | null)[][],
): string {
  const cell = (v: string | number | null) => {
    const s = v === null ? '' : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return (
    [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
  );
}
