import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type pg from 'pg';
import type { JobDefinition } from './types.js';

// GM-28d: keeps the DAAD data fresh. Every hour it asks "is a DAAD run due?" and, if so, starts the
// api's command. Asking every hour (instead of a fixed weekly cron) means a laptop that was off on
// Monday catches up the next time the worker runs.
//
//   list check (`npm run daad:check`):  due 7 days after the last ACCEPTED list check
//   page re-read (`npm run daad:reread`): due 30 days after the last ACCEPTED re-read
//
// A run that failed or was refused is not tried again within 24 hours, so a DAAD problem never
// turns into a request every hour. A refused run waits for a person anyway (read its report).
// The DAAD code lives in the api; the worker only starts its command and never imports api code.

export type DaadRunKind = 'list' | 'pages';

export const PERIOD_DAYS: Record<DaadRunKind, number> = { list: 7, pages: 30 };
export const RETRY_AFTER_HOURS = 24;
const SCRIPT: Record<DaadRunKind, string> = {
  list: 'daad:check',
  pages: 'daad:reread',
};

export interface LastRuns {
  // Start of the last accepted run per kind; null = never.
  accepted: Record<DaadRunKind, Date | null>;
  // Start of the last attempt per kind that was not a dry run (accepted, refused or failed).
  attempted: Record<DaadRunKind, Date | null>;
}

const DAY = 24 * 60 * 60 * 1000;

// Which runs are due now, list first (a re-read uses the list's tags). Pure, so it is unit tested.
export function dueRuns(last: LastRuns, now: Date): DaadRunKind[] {
  return (['list', 'pages'] as const).filter((kind) => {
    const accepted = last.accepted[kind];
    const attempted = last.attempted[kind];
    const stale =
      !accepted ||
      now.getTime() - accepted.getTime() >= PERIOD_DAYS[kind] * DAY;
    // Any attempt in the last 24 hours (if it was accepted, the run is not stale anyway).
    const triedRecently =
      attempted !== null &&
      now.getTime() - attempted.getTime() < RETRY_AFTER_HOURS * 60 * 60 * 1000;
    return stale && !triedRecently;
  });
}

export async function readLastRuns(pool: pg.Pool): Promise<LastRuns> {
  const { rows } = await pool.query<{
    kind: DaadRunKind;
    accepted: Date | null;
    attempted: Date | null;
  }>(
    `SELECT kind,
            max(started_at) FILTER (WHERE status = 'accepted') AS accepted,
            max(started_at) FILTER (WHERE status <> 'dry_run') AS attempted
       FROM daad_sync_run
      GROUP BY kind`,
  );
  const last: LastRuns = {
    accepted: { list: null, pages: null },
    attempted: { list: null, pages: null },
  };
  for (const row of rows) {
    last.accepted[row.kind] = row.accepted;
    last.attempted[row.kind] = row.attempted;
  }
  return last;
}

// scraper/src/jobs (or scraper/dist/jobs) -> the repo -> app/api. Exported so a test catches a
// folder move: a wrong path here would only show up as a failed run once an hour.
export const API_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  'app',
  'api',
);

// Starts `npm run <script>` in the api folder and gives back its exit code (0 fine, 1 error,
// 2 refused). The command's own output goes to the worker's console.
export function runApiScript(script: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn('npm', ['run', script], {
      cwd: API_DIR,
      shell: true,
      stdio: 'inherit',
    });
    child.on('error', reject);
    child.on('exit', (code) => resolve(code ?? 1));
  });
}

export function createDaadSyncDue(deps: {
  lastRuns: () => Promise<LastRuns>;
  runScript: (script: string) => Promise<number>;
  now?: () => Date;
}): JobDefinition {
  return {
    name: 'daad-sync-due',
    schedule: '17 * * * *', // every hour, at minute 17
    queue: {
      // The hourly schedule IS the retry, so pg-boss must not retry on top of it.
      retryLimit: 0,
      // A page re-read takes about 25 minutes; the default 10-minute limit would cut it off.
      expireInSeconds: 2 * 60 * 60,
      // At most one waiting and one running: a long re-read never piles up hourly copies.
      policy: 'stately',
    },
    handler: async (_job, log) => {
      const due = dueRuns(
        await deps.lastRuns(),
        (deps.now ?? (() => new Date()))(),
      );
      if (due.length === 0) return;
      for (const kind of due) {
        log.info('daad run due', { kind, script: SCRIPT[kind] });
        const code = await deps.runScript(SCRIPT[kind]);
        if (code === 2) {
          // Refused: the guard did its job. A person reads the report; nothing to retry now.
          log.warn('daad run refused, read its report', { kind });
          return;
        }
        if (code !== 0) {
          // The run is logged as failed in daad_sync_run; it is tried again in 24 hours.
          throw new Error(`npm run ${SCRIPT[kind]} exited with ${code}`);
        }
        log.info('daad run done', { kind });
      }
    },
  };
}
