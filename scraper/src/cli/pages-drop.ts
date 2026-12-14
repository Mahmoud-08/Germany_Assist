// GM-67: stores the pages a person saved by hand into _inbox/drop/ (see pages/drop.ts for the
// file names). A stored file moves to _inbox/drop/done/; a refused one stays, with the reason
// printed, so it can be saved again.
//
//   npm run pages:drop
//   npm run pages:drop -- --dry-run      only say what each file would become
import '../env.js';
import { mkdir, readdir, readFile, rename } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { loadConfig } from '../config.js';
import { parseDropName, storeDrop } from '../pages/drop.js';
import { createStore } from '../pages/store.js';

// scraper/ is the working folder of every npm script; _inbox/ is at the repo root.
export const DROP_DIR = path.resolve('..', '_inbox', 'drop');

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const config = loadConfig(process.env);
  const pool = new pg.Pool({ connectionString: config.DATABASE_URL });
  const store = createStore(pool);
  await mkdir(path.join(DROP_DIR, 'done'), { recursive: true });

  try {
    const files = (await readdir(DROP_DIR, { withFileTypes: true }))
      .filter((f) => f.isFile())
      .map((f) => f.name);
    if (files.length === 0) console.log(`nothing in ${DROP_DIR}`);
    let stored = 0;
    for (const file of files) {
      const name = parseDropName(file);
      if (!name) {
        console.log(
          `skip  ${file}: name it <DAAD number>.html|.pdf or <page id>.html|.pdf`,
        );
        continue;
      }
      if (dryRun) {
        console.log(`would store ${file} (${name.kind}) for "${name.ref}"`);
        continue;
      }
      const outcome = await storeDrop(
        store,
        name,
        await readFile(path.join(DROP_DIR, file)),
      );
      if (!outcome.ok) {
        console.log(`REFUSED ${file}: ${outcome.reason}`);
        continue;
      }
      await rename(
        path.join(DROP_DIR, file),
        path.join(DROP_DIR, 'done', file),
      );
      stored++;
      console.log(
        `stored ${file} -> ${outcome.page.url} (${outcome.chars} characters, ${outcome.isNew ? 'new version' : 'same text as before'}, ${outcome.linksFound} links to fetch)`,
      );
    }
    if (stored > 0)
      console.log(
        'next: npm run pages:fetch -- --new (fetches the links found), then the extraction',
      );
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
