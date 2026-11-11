// Writes what the extraction would send for one program into files, so it can be read and answered
// by hand without the API (GM-31, "plan A" in docs/extraction-options.md).
//
//   npm run extract:export -- --program 8977 --model by-hand:claude-sonnet-5-5
//   npm run extract:export -- --program 8977 --model by-hand:claude-sonnet-5-5 --out ../_inbox/extractions
//
// --program takes the DAAD number or the program id. --model is a LABEL that says who answers; it
// becomes the run's model and is part of the input hash, so use the same label when importing.
// Files go to <out>/<daad number or id>/ (default ../_inbox/extractions, which is gitignored):
//   system-prompt.md   the instructions (the same for every program)
//   input.md           the program and its pages, cited by id P1, P2, ...
//   meta.json          the input hash, the program id and the page list: the answer file needs these
// Reads the database only. No network, no cost.
import 'dotenv/config';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { loadConfig } from '../config.js';
import { exportInput } from '../extract/by-hand.js';
import { createExtractStore } from '../extract/store.js';

function parseArgs(argv: string[]) {
  const options = { program: '', model: '', out: '../_inbox/extractions' };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--program') options.program = argv[++i] ?? '';
    else if (arg === '--model') options.model = argv[++i] ?? '';
    else if (arg === '--out') options.out = argv[++i] ?? '';
    else throw new Error(`unknown option ${arg}`);
  }
  if (!options.program)
    throw new Error('--program needs a DAAD number or a program id');
  if (!options.model)
    throw new Error('--model needs a label, e.g. by-hand:claude-sonnet-5-5');
  if (!options.out) throw new Error('--out needs a folder');
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const config = loadConfig(process.env);
  const pool = new pg.Pool({ connectionString: config.DATABASE_URL });
  const store = createExtractStore(pool);
  try {
    const programId = await store.resolveProgram(options.program);
    if (!programId)
      throw new Error(`no program with id or DAAD number ${options.program}`);
    const outcome = await exportInput(store, programId, options.model);
    if (outcome.kind !== 'ready') {
      throw new Error(
        `nothing to export for ${options.program}: ${outcome.kind}`,
      );
    }
    const { input } = outcome;
    const dir = path.resolve(options.out, options.program);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'system-prompt.md'), input.systemPrompt);
    await writeFile(path.join(dir, 'input.md'), input.userMessage);
    // meta.json is everything except the two big texts, which have their own files.
    const meta = { ...input, systemPrompt: undefined, userMessage: undefined };
    await writeFile(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2));
    const chars = input.pages.reduce((sum, p) => sum + p.chars, 0);
    console.log(`${input.program} (${input.university})`);
    console.log(
      `${input.pages.length} pages, ${chars.toLocaleString('en')} characters, ${input.skipped.length} left out`,
    );
    console.log(`written to ${dir}`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
