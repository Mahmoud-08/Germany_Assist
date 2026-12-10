// Puts programs on the extraction queue (GM-31). The worker (`npm run dev`, with the key of
// EXTRACT_PROVIDER in scraper/.env: GEMINI_API_KEY by default since GM-66) then asks the model to
// read each program's stored pages.
//
//   npm run extract:enqueue -- --program 9179 --dry-run   what WOULD be sent for one program (DAAD
//                                                          number or program id), with an estimate
//   npm run extract:enqueue -- --limit 20 --dry-run       the same for the first 20 programs by name
//   npm run extract:enqueue -- --program 9179 --program 4321   queue these programs
//   npm run extract:enqueue -- --limit 20                 queue the first 20 programs by name
//   npm run extract:enqueue -- --all                      queue every program (free on Gemini; costs real money on Claude)
//   add --force                                           ask again even when the input is unchanged
//
// One of --program, --limit or --all is required, so a typo never starts a full, paid run.
// The dry run reads the database only: no network, no cost. Running the command twice is
// harmless: a program already waiting is not queued again, and the job skips a program whose
// exact input already has a successful run.
import 'dotenv/config';
import pg from 'pg';
import { costUsd } from '../extract/client.js';
import {
  enqueueExtraction,
  EXTRACT_PROGRAM_QUEUE,
} from '../extract/enqueue.js';
import { SYSTEM_PROMPT } from '../extract/prompt.js';
import { choosePages } from '../extract/select-pages.js';
import { createExtractStore, type ExtractStore } from '../extract/store.js';
import { loadConfig } from '../config.js';
import { createExtractProgram } from '../jobs/extract-program.js';
import { createBoss, queueSettings } from '../queue.js';

interface Options {
  dryRun: boolean;
  force: boolean;
  all: boolean;
  limit?: number;
  programs: string[];
}

function parseArgs(argv: string[]): Options {
  const options: Options = {
    dryRun: false,
    force: false,
    all: false,
    programs: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--force') options.force = true;
    else if (arg === '--all') options.all = true;
    else if (arg === '--limit') options.limit = Number(argv[++i]);
    else if (arg === '--program') {
      const value = argv[++i];
      if (!value)
        throw new Error('--program needs a DAAD number or a program id');
      options.programs.push(value);
    } else throw new Error(`unknown option ${arg}`);
  }
  if (options.limit !== undefined && !(options.limit > 0)) {
    throw new Error('--limit needs a number above 0');
  }
  const choices = [
    options.all,
    options.limit !== undefined,
    options.programs.length > 0,
  ];
  if (choices.filter(Boolean).length !== 1) {
    throw new Error(
      'say which programs: exactly one of --program X, --limit N or --all',
    );
  }
  return options;
}

async function chooseProgramIds(
  store: ExtractStore,
  options: Options,
): Promise<string[]> {
  if (options.programs.length === 0) return store.programIds(options.limit);
  const ids: string[] = [];
  for (const wanted of options.programs) {
    const id = await store.resolveProgram(wanted);
    if (!id) throw new Error(`no program with id or DAAD number ${wanted}`);
    ids.push(id);
  }
  return ids;
}

// Rough planning numbers, not measurements: German and English text runs at about 3.5
// characters per token, and the answer (thinking plus JSON) is guessed at 6,000 tokens. The
// worker stores the real token counts and cost of every run (see `extract:report`).
const CHARS_PER_TOKEN = 3.5;
const GUESSED_OUTPUT_TOKENS = 6000;

async function dryRun(
  store: ExtractStore,
  ids: string[],
  model: string,
): Promise<void> {
  console.log('DRY RUN: nothing is queued, nothing is sent to Claude.');
  console.log(
    `model: ${model} (estimates: ${CHARS_PER_TOKEN} characters per token, ${GUESSED_OUTPUT_TOKENS} output tokens)\n`,
  );
  let totalTokens = 0;
  let totalCost = 0;
  let runnable = 0;
  const notRunnable: string[] = [];
  for (const id of ids) {
    const input = await store.programInput(id);
    if (!input) continue;
    const name = `${input.program.name} (${input.program.university})`;
    if (!input.hasWebsite) {
      notRunnable.push(
        `${name}: no stored program website (${input.program.officialUrl ?? 'no address'})`,
      );
      continue;
    }
    const selection = choosePages(input.candidates);
    if (selection.pages.length === 0) {
      notRunnable.push(`${name}: no page with text`);
      continue;
    }
    runnable++;
    const tokens = Math.round(
      (selection.chars + SYSTEM_PROMPT.length) / CHARS_PER_TOKEN,
    );
    const cost = costUsd(model, {
      inputTokens: tokens,
      outputTokens: GUESSED_OUTPUT_TOKENS,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    });
    totalTokens += tokens;
    totalCost += cost ?? 0;
    const pdfs = selection.pages.filter((p) => p.isPdf).length;
    const over = selection.skipped.filter(
      (s) => s.reason === 'over_cap',
    ).length;
    const scans = selection.skipped.filter(
      (s) => s.reason === 'no_text',
    ).length;
    console.log(
      `${name}\n  ${selection.pages.length} pages (${pdfs} PDFs), ${selection.chars.toLocaleString('en')} characters, ` +
        `about ${tokens.toLocaleString('en')} tokens, about $${(cost ?? 0).toFixed(2)}` +
        (over ? ` | ${over} left out over the cap` : '') +
        (scans ? ` | ${scans} without text` : ''),
    );
    if (ids.length <= 3) {
      for (const p of selection.pages) {
        console.log(
          `    ${p.id.padEnd(4)} level ${p.level} score ${String(p.score).padStart(2)}  ${p.text.length.toLocaleString('en').padStart(8)}  ${p.url}`,
        );
      }
      for (const s of selection.skipped) {
        console.log(
          `    --   ${s.reason.padEnd(8)}  ${s.chars.toLocaleString('en').padStart(8)}  ${s.url}`,
        );
      }
    }
  }
  console.log(`\nprograms that would run:  ${runnable} of ${ids.length}`);
  console.log(`input tokens, about:      ${totalTokens.toLocaleString('en')}`);
  console.log(
    `cost, about:              $${totalCost.toFixed(2)} (before the cache discount on the instructions)`,
  );
  if (notRunnable.length > 0) {
    console.log(`\nnot runnable (${notRunnable.length}):`);
    for (const line of notRunnable) console.log(`  ${line}`);
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const config = loadConfig(process.env);
  const pool = new pg.Pool({ connectionString: config.DATABASE_URL });
  const store = createExtractStore(pool);
  try {
    const ids = await chooseProgramIds(store, options);
    if (options.dryRun) return await dryRun(store, ids, config.EXTRACT_MODEL);

    const boss = createBoss(config.DATABASE_URL);
    boss.on('error', (error) => console.error('pg-boss error', error.message));
    await boss.start();
    try {
      // The queue settings come from the job definition; the client is never called here.
      const job = createExtractProgram({
        store,
        client: { extract: () => Promise.reject(new Error('not used')) },
        model: config.EXTRACT_MODEL,
      });
      await boss.createQueue(EXTRACT_PROGRAM_QUEUE, queueSettings(job));
      let queued = 0;
      for (const programId of ids) {
        if (await enqueueExtraction(boss, { programId, force: options.force }))
          queued++;
      }
      console.log(
        `programs: ${ids.length} | queued: ${queued} | already waiting: ${ids.length - queued}`,
      );
      const keyName =
        config.EXTRACT_PROVIDER === 'gemini'
          ? 'GEMINI_API_KEY'
          : 'ANTHROPIC_API_KEY';
      if (!config[keyName]) {
        console.log(
          `note: no ${keyName} in scraper/.env, so the worker will not run them until you add one.`,
        );
      }
    } finally {
      await boss.stop({ graceful: true });
    }
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
