// What the extraction (GM-31) has done so far. Reads the database only.
//
//   npm run extract:report
import 'dotenv/config';
import pg from 'pg';
import { loadConfig } from '../config.js';
import { createExtractStore } from '../extract/store.js';

async function main() {
  const config = loadConfig(process.env);
  const pool = new pg.Pool({ connectionString: config.DATABASE_URL });
  try {
    const r = await createExtractStore(pool).report();
    const runs = r.runs.reduce((sum, x) => sum + x.n, 0);
    console.log(
      `runs: ${runs} (${r.runs.map((x) => `${x.status} ${x.n}`).join(', ') || 'none yet'})`,
    );
    console.log(`programs without a run: ${r.programsWithoutRun}`);
    console.log(
      `tokens: ${r.tokens.input.toLocaleString('en')} in, ${r.tokens.output.toLocaleString('en')} out, ` +
        `${r.tokens.cacheRead.toLocaleString('en')} read from cache | cost: $${r.costUsd.toFixed(2)}` +
        (runs > 0 ? ` ($${(r.costUsd / runs).toFixed(3)} per run)` : ''),
    );

    if (r.errors.length > 0) {
      console.log('\nfailed runs (no facts stored), by reason:');
      for (const e of r.errors)
        console.log(`  ${String(e.n).padStart(4)}  ${e.error}`);
    }

    console.log('\nfacts stored (succeeded runs), by topic and status:');
    const topics = [...new Set(r.facts.map((f) => f.topic))];
    for (const topic of topics) {
      const parts = r.facts
        .filter((f) => f.topic === topic)
        .map((f) => `${f.status} ${f.n}`);
      console.log(`  ${topic.padEnd(18)} ${parts.join(', ')}`);
    }
    if (topics.length === 0) console.log('  none yet');

    const dropped = Object.entries(r.dropped);
    if (dropped.length > 0) {
      console.log('\nfacts dropped, by reason:');
      for (const [reason, n] of dropped)
        console.log(`  ${String(n).padStart(4)}  ${reason}`);
    }

    console.log(
      `\nprograms with no stored website (cannot run): ${r.programsWithoutWebsite.length}`,
    );
    for (const p of r.programsWithoutWebsite) {
      console.log(`  ${p.name} | ${p.officialUrl ?? 'no address'}`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
