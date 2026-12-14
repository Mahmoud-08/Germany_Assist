// GM-67: writes each program's path to its pages in plain words (website, the link text clicked,
// the page or PDF reached) into _inbox/reports/trails.md. Reads the database only.
//
//   npm run pages:trail                     every program, into the file
//   npm run pages:trail -- --program 8977   one program, printed here
import '../env.js';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { loadConfig } from '../config.js';
import { PROMPT_VERSION } from '../extract/prompt.js';
import { loadProgramRows } from '../status/program-status.js';
import { formatTrail, loadTrailData } from '../status/trail.js';

async function main() {
  const args = process.argv.slice(2);
  const only = args[0] === '--program' ? args[1] : undefined;
  if (args.length > 0 && !only)
    throw new Error('usage: pages:trail [--program <DAAD number or id>]');
  const config = loadConfig(process.env);
  const pool = new pg.Pool({ connectionString: config.DATABASE_URL });
  try {
    const programs = (await loadProgramRows(pool, PROMPT_VERSION)).filter(
      (p) => !only || p.daadRef === only || p.programId === only,
    );
    if (programs.length === 0) throw new Error(`no program "${only}"`);
    const rootIds = programs
      .map((p) => p.websitePageId)
      .filter((id): id is string => !!id);
    const { pages, edges } = await loadTrailData(pool, rootIds);
    const blocks = programs.map((p) =>
      formatTrail(
        {
          daadRef: p.daadRef,
          name: p.name,
          university: p.university,
          root: p.websitePageId ? (pages.get(p.websitePageId) ?? null) : null,
        },
        pages,
        edges,
      ),
    );
    if (only) {
      console.log(blocks.join('\n'));
      return;
    }
    const dir = path.resolve('..', '_inbox', 'reports');
    await mkdir(dir, { recursive: true });
    const file = path.join(dir, 'trails.md');
    await writeFile(
      file,
      `# How each program's pages were reached\n\nWritten by \`npm run pages:trail\`, ${new Date().toISOString().slice(0, 10)}. ${programs.length} programs.\n\n${blocks.join('\n')}`,
    );
    console.log(`written: ${file}`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
