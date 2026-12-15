// GM-66: reads programs with every free model on the owner's list at the same time (EXTRACT_MODELS
// in scraper/.env, e.g. "gemini-4-hydrogen:5,gemini-3.5-flash-lite:15"). The fastest run that never
// costs money: each model has its own daily quota, and they all work in parallel (extract/batch.ts).
//
//   npm run extract:run -- --program 8977 --program 10332   these programs (DAAD number or id)
//   npm run extract:run -- --limit 20                      the first 20 programs by name
//   npm run extract:run -- --all                           every program
//   add --dry-run                                          only say what would be read
//   add --again                                            read programs even if already done (to compare)
//   add --grouped                                          GM-68: several programs per request
//                                                          (extract/group.ts), one request a minute
//                                                          per model; shows the groups first
//
// Programs that already have a succeeded run with the current prompt are skipped, whichever model
// read them. So when the daily quotas run out it stops, and the same command after the reset
// (10:00 Cairo time) continues where it stopped. It does NOT start the worker's other jobs (the
// DAAD sync), so it is safe to run on its own.
import '../env.js';
import pg from 'pg';
import { loadConfig, requireApiKey } from '../config.js';
import { runBatch, type ProgramResult } from '../extract/batch.js';
import { createClaudeClient } from '../extract/claude.js';
import { createGeminiClient } from '../extract/gemini.js';
import { createGroqClient, GROQ_PREFIX } from '../extract/groq.js';
import {
  extractGroup,
  packGroups,
  prepareForGroups,
  type Group,
} from '../extract/group.js';
import type { RunOutcome } from '../extract/run.js';
import { PROMPT_VERSION } from '../extract/prompt.js';
import { createExtractStore } from '../extract/store.js';
import { secondsUntilQuotaReset } from '../jobs/extract-program.js';

interface Options {
  dryRun: boolean;
  grouped: boolean;
  again: boolean;
  all: boolean;
  limit?: number;
  programs: string[];
}

function parseArgs(argv: string[]): Options {
  const options: Options = {
    dryRun: false,
    grouped: false,
    again: false,
    all: false,
    programs: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--all') options.all = true;
    else if (arg === '--grouped') options.grouped = true;
    else if (arg === '--again') options.again = true;
    else if (arg === '--limit') options.limit = Number(argv[++i]);
    else if (arg === '--program') {
      const value = argv[++i];
      if (!value)
        throw new Error('--program needs a DAAD number or a program id');
      options.programs.push(value);
    } else throw new Error(`unknown option ${arg}`);
  }
  if (options.limit !== undefined && !(options.limit > 0))
    throw new Error('--limit needs a number above 0');
  const choices = [
    options.all,
    options.limit !== undefined,
    options.programs.length > 0,
  ];
  if (choices.filter(Boolean).length !== 1)
    throw new Error(
      'say which programs: exactly one of --program X, --limit N or --all',
    );
  return options;
}

// "succeeded 11 facts (1 dropped)", "no text", "ERROR ...": one short word for each outcome.
function describe(result: ProgramResult): string {
  if ('error' in result) return `ERROR ${result.error.slice(0, 120)}`;
  const o = result.outcome;
  if (o.kind === 'succeeded' || o.kind === 'failed')
    return `${o.kind} ${o.facts} facts${o.dropped ? ` (${o.dropped} dropped)` : ''}${o.error ? `: ${o.error}` : ''}`;
  return o.kind.replace(/_/g, ' ');
}

function kindOf(result: ProgramResult): string {
  return 'error' in result ? 'error' : result.outcome.kind;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const config = loadConfig(process.env);
  const key = requireApiKey(config);
  const pool = new pg.Pool({ connectionString: config.DATABASE_URL });
  const store = createExtractStore(pool);
  try {
    let ids: string[];
    if (options.programs.length > 0) {
      ids = [];
      for (const wanted of options.programs) {
        const id = await store.resolveProgram(wanted);
        if (!id) throw new Error(`no program ${wanted}`);
        ids.push(id);
      }
    } else ids = await store.programIds(options.limit);

    const done = await store.doneProgramIds(PROMPT_VERSION);
    const todo = options.again ? ids : ids.filter((id) => !done.has(id));
    const models = config.EXTRACT_MODELS;
    console.log(
      `programs: ${ids.length} | already done with prompt v${PROMPT_VERSION}: ${ids.length - todo.length} | to read: ${todo.length}`,
    );
    console.log(
      `models (${config.EXTRACT_PROVIDER}, all at once): ${models.map((m) => `${m.model} ${m.rpm}/min`).join(', ')}`,
    );
    if (todo.length === 0) return;

    // GM-68: with --grouped, a queue item is a group of programs (one request), not one program.
    let units = todo;
    let groups = new Map<string, Group>();
    const before: { programId: string; outcome: RunOutcome }[] = [];
    if (options.grouped) {
      const { ready, notReady } = await prepareForGroups(store, todo);
      before.push(...notReady);
      const packed = packGroups(ready);
      groups = new Map(packed.map((g, i) => [`group ${i + 1}`, g]));
      units = [...groups.keys()];
      console.log(
        `groups: ${packed.length} requests for ${ready.length} programs (${notReady.length} have nothing to read)`,
      );
      for (const [key, g] of groups)
        console.log(
          `  ${key}: ${g.programs.length} programs, ~${Math.round(g.chars / 3500)}k tokens, ${g.programs
            .map((p) => p.program.university)
            .filter((u, i, a) => a.indexOf(u) === i)
            .join(' | ')}`,
        );
    }
    if (options.dryRun) return;

    // GM-68: a "groq/..." lane talks to Groq with its own key; the others to the main provider.
    // A second Gemini key (GEMINI_API_KEY2) doubles the daily quota: same models, separate lanes,
    // each key's lanes use its own quota independently.
    const geminiKeys: { key: string; group: string }[] = [];
    if (config.EXTRACT_PROVIDER === 'gemini') {
      if (key) geminiKeys.push({ key, group: 'gemini1' });
      if (config.GEMINI_API_KEY2)
        geminiKeys.push({ key: config.GEMINI_API_KEY2, group: 'gemini2' });
      if (config.GEMINI_API_KEY3)
        geminiKeys.push({ key: config.GEMINI_API_KEY3, group: 'gemini3' });
      if (config.GEMINI_API_KEY4)
        geminiKeys.push({ key: config.GEMINI_API_KEY4, group: 'gemini4' });
      if (geminiKeys.length > 1)
        console.log(
          `using ${geminiKeys.length} Gemini keys: ${geminiKeys.length} times the daily quota`,
        );
    }
    const lanes = [
      ...models.map(({ model, rpm }) =>
        model.startsWith(GROQ_PREFIX)
          ? {
              model,
              keyGroup: 'groq',
              client: createGroqClient(config.GROQ_API_KEY!, { rpm }),
            }
          : config.EXTRACT_PROVIDER === 'gemini'
            ? {
                model,
                keyGroup: 'gemini1',
                client: createGeminiClient(geminiKeys[0].key, {
                  rpm: options.grouped ? 1 : rpm,
                }),
              }
            : {
                model,
                keyGroup: config.EXTRACT_PROVIDER,
                client: createClaudeClient(key),
              },
      ),
      // Every extra Gemini key: the same models again, separate lanes, its own quota.
      ...geminiKeys.slice(1).flatMap(({ key: extraKey, group }) =>
        models
          .filter((m) => !m.model.startsWith(GROQ_PREFIX))
          .map(({ model, rpm }) => ({
            model,
            keyGroup: group,
            client: createGeminiClient(extraKey, {
              rpm: options.grouped ? 1 : rpm,
            }),
          })),
      ),
    ];
    for (const r of before)
      console.log(`${r.programId}: ${r.outcome.kind.replace(/_/g, ' ')}`);
    let n = 0;
    const summary = await runBatch(
      {
        store,
        lanes,
        ...(options.grouped
          ? {
              read: (unit, lane) =>
                extractGroup(
                  { store, client: lane.client, model: lane.model },
                  groups.get(unit)!,
                ),
              programsOf: (unit) =>
                groups.get(unit)!.programs.map((p) => p.programId),
            }
          : {}),
        onResult: (r) =>
          console.log(
            `[${++n}/${todo.length - before.length}] ${r.programId} ${r.model} ${r.seconds}s: ${describe(r)}`,
          ),
      },
      units,
    );

    // The summary: by outcome, by model, and what is left for the next run.
    const count = (list: string[]) =>
      Object.entries(
        list.reduce<Record<string, number>>(
          (acc, k) => ({ ...acc, [k]: (acc[k] ?? 0) + 1 }),
          {},
        ),
      )
        .map(([k, v]) => `${k} ${v}`)
        .join(', ') || 'none';
    console.log('\nsummary');
    console.log(`  by outcome: ${count(summary.results.map(kindOf))}`);
    console.log(
      `  by model:   ${count(summary.results.filter((r) => kindOf(r) === 'succeeded').map((r) => r.model))}`,
    );
    if (summary.stopped) {
      console.log(`  STOPPED: ${summary.stopped}`);
      console.log(
        '  Check the key named above in scraper/.env (GEMINI_API_KEY or GROQ_API_KEY; the file wins over a key set in Windows, see src/env.ts).',
      );
      process.exitCode = 1;
    }
    if (summary.outOfQuota.length > 0)
      console.log(`  daily quota used up: ${summary.outOfQuota.join(', ')}`);
    if (summary.left.length > 0) {
      const reset = new Date(
        Date.now() + secondsUntilQuotaReset(new Date()) * 1000,
      );
      const cairo = reset.toLocaleString('en-GB', {
        timeZone: 'Africa/Cairo',
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
      console.log(
        `  left for the next run: ${summary.left.length} programs. The free quotas reset at ${cairo} (Cairo time): run the same command again then.`,
      );
    }
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
