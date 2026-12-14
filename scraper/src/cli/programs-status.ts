// GM-67: where every program stands, and what to do next. Reads the database only (and the file
// names in _inbox/drop/). Writes three files into _inbox/reports/ (ignored by git):
//
//   program-status.csv   one row per program: stage, reason, next action
//   failures.csv         only the programs that need something done (not ready, not extracted)
//   failed-pages.csv     every failed page on a program's way, with the page id to name a manual drop
//
//   npm run programs:status
import '../env.js';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { loadConfig } from '../config.js';
import { PROMPT_VERSION } from '../extract/prompt.js';
import { parseDropName } from '../pages/drop.js';
import { NEXT_ACTION } from '../pages/next-actions.js';
import {
  loadFailedPages,
  loadProgramRows,
  programStage,
  toCsv,
  type Stage,
} from '../status/program-status.js';

const INBOX = path.resolve('..', '_inbox');
const REPORTS = path.join(INBOX, 'reports');
const DONE: Stage[] = ['ready', 'extracted', 'extracted_old_prompt'];

async function dropRefs(): Promise<Set<string>> {
  try {
    const files = await readdir(path.join(INBOX, 'drop'));
    return new Set(
      files.map((f) => parseDropName(f)?.ref).filter((r): r is string => !!r),
    );
  } catch {
    return new Set();
  }
}

async function main() {
  const config = loadConfig(process.env);
  const pool = new pg.Pool({ connectionString: config.DATABASE_URL });
  try {
    const rows = await loadProgramRows(pool, PROMPT_VERSION);
    const drops = await dropRefs();
    const withStage = rows.map((r) => ({
      row: r,
      status: programStage(
        r,
        drops.has(r.daadRef ?? '') ||
          drops.has(r.programId) ||
          (r.websitePageId !== null && drops.has(r.websitePageId)),
      ),
    }));

    const header = [
      'program_id',
      'daad_ref',
      'university',
      'program',
      'url',
      'stage',
      'reason',
      'next_action',
      'pages_with_text',
      'pages_failed',
    ];
    const line = ({ row: r, status: s }: (typeof withStage)[number]) => [
      r.programId,
      r.daadRef,
      r.university,
      r.name,
      r.officialUrl,
      s.stage,
      s.reason,
      s.nextAction,
      r.pagesWithText,
      r.pagesFailed,
    ];
    const failing = withStage.filter((x) => !DONE.includes(x.status.stage));

    const failed = await loadFailedPages(pool, rows);
    const byId = new Map(rows.map((r) => [r.programId, r]));
    const failedLines = failed.map((f) => {
      const p = byId.get(f.programId)!;
      return [
        p.daadRef,
        p.university,
        p.name,
        f.pageId,
        f.url,
        f.depth,
        f.failure,
        f.detail,
        NEXT_ACTION[f.failure],
      ];
    });

    await mkdir(REPORTS, { recursive: true });
    await writeFile(
      path.join(REPORTS, 'program-status.csv'),
      toCsv(header, withStage.map(line)),
    );
    await writeFile(
      path.join(REPORTS, 'failures.csv'),
      toCsv(header, failing.map(line)),
    );
    await writeFile(
      path.join(REPORTS, 'failed-pages.csv'),
      toCsv(
        [
          'daad_ref',
          'university',
          'program',
          'page_id',
          'url',
          'depth',
          'failure',
          'detail',
          'next_action',
        ],
        failedLines,
      ),
    );

    const counts = new Map<string, number>();
    for (const x of withStage)
      counts.set(x.status.stage, (counts.get(x.status.stage) ?? 0) + 1);
    console.log(`programs: ${rows.length} (prompt version ${PROMPT_VERSION})`);
    for (const [stage, n] of [...counts].sort((a, b) => b[1] - a[1]))
      console.log(`  ${stage.padEnd(22)} ${n}`);
    console.log(`failed pages on the way: ${failed.length}`);
    console.log(
      `written to ${REPORTS}: program-status.csv, failures.csv, failed-pages.csv`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
