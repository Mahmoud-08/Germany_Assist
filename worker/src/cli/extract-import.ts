// Stores an answer written by hand (GM-31, "plan A" in docs/extraction-options.md). It runs the
// SAME checks as an answer from the API: the answer must fit the schema, each fact must pass the
// fact rules, and each quote must be found in the stored page it cites. An invalid answer is
// rejected and nothing is stored; a fact that fails is dropped and counted, like in an API run.
//
//   npm run extract:import -- --file ../_inbox/extractions/8977/answer.json --dry-run   check only
//   npm run extract:import -- --file ../_inbox/extractions/8977/answer.json             check and store
//
// The file is JSON: { "programId": "...", "model": "by-hand:claude-sonnet-5-5",
//   "inputHash": "...", "answer": { ...the answer shape from extract/schema.ts... } }
// programId and inputHash come from meta.json (see `npm run extract:export`). If the stored pages
// changed since the export the hash no longer matches and the file is rejected.
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { loadConfig } from '../config.js';
import { importAnswer } from '../extract/by-hand.js';
import { createExtractStore } from '../extract/store.js';

function parseArgs(argv: string[]) {
  const options = { file: '', dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--file') options.file = argv[++i] ?? '';
    else if (arg === '--dry-run') options.dryRun = true;
    else throw new Error(`unknown option ${arg}`);
  }
  if (!options.file)
    throw new Error('--file needs the path of the answer file');
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const config = loadConfig(process.env);
  let file: unknown;
  try {
    file = JSON.parse(await readFile(options.file, 'utf8'));
  } catch (error) {
    throw new Error(
      `cannot read ${options.file} as JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const pool = new pg.Pool({ connectionString: config.DATABASE_URL });
  try {
    const outcome = await importAnswer(
      { store: createExtractStore(pool) },
      file,
      {
        dryRun: options.dryRun,
      },
    );
    if (outcome.kind === 'rejected') {
      console.error(`REJECTED, nothing stored: ${outcome.error}`);
      process.exitCode = 1;
      return;
    }
    const topics = Object.entries(outcome.byTopic)
      .map(([t, n]) => `${t} ${n}`)
      .join(', ');
    const dropped = Object.entries(outcome.dropped)
      .map(([r, n]) => `${r} ${n}`)
      .join(', ');
    console.log(
      `${outcome.kind === 'stored' ? 'STORED' : 'CHECKED (dry run, nothing stored)'}: ${outcome.facts} facts` +
        (topics ? ` (${topics})` : ''),
    );
    console.log(`dropped: ${dropped || 'none'}`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
