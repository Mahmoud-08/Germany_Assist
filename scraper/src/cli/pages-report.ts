// Shows where the page fetching stands: how many pages are queued, fetched or failed, and the
// list of failed pages with the reason and what to do about each (the "stuck list").
//
//   npm run pages:report
import 'dotenv/config';
import pg from 'pg';
import { loadConfig } from '../config.js';
import { NEXT_ACTION } from '../pages/next-actions.js';
import { createStore } from '../pages/store.js';

async function main() {
  const config = loadConfig(process.env);
  const pool = new pg.Pool({ connectionString: config.DATABASE_URL });
  try {
    const report = await createStore(pool).report();
    const total = Object.values(report.byStatus).reduce((a, b) => a + b, 0);
    console.log(`pages: ${total}`);
    for (const status of ['fetched', 'queued', 'failed']) {
      console.log(`  ${status.padEnd(8)} ${report.byStatus[status] ?? 0}`);
    }
    console.log(`PDFs stored: ${report.pdfsStored}`);
    console.log(
      'by depth (0 = program website, 1 and 2 = found by following links):',
    );
    for (const [depth, counts] of Object.entries(report.byDepth)) {
      const parts = ['fetched', 'queued', 'failed'].map(
        (s) => `${s} ${counts[s] ?? 0}`,
      );
      console.log(`  depth ${depth}: ${parts.join(', ')}`);
    }

    const byFailure = new Map<string, typeof report.stuck>();
    for (const row of report.stuck) {
      byFailure.set(row.failure, [...(byFailure.get(row.failure) ?? []), row]);
    }
    for (const [failure, rows] of byFailure) {
      console.log(`\n${failure} (${rows.length})`);
      console.log(`  next: ${NEXT_ACTION[rows[0].failure]}`);
      for (const row of rows) {
        console.log(`  - ${row.url}  [${row.detail ?? ''}]`);
      }
    }
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
