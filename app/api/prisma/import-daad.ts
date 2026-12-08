// Loads the DAAD pages saved by `npm run pull:daad` into the database (GM-28b).
//
//   npm run import:daad                 import everything
//   npm run import:daad -- --dry-run    read and check every page, write nothing to the database
//   npm run import:daad -- --limit 20   only the first 20 pages (a trial)
//
// Needs, in _inbox/daad/: the ACCEPTED state the daad:* commands keep (manifest.json,
// detail/*.html, list.json, tags.json). Use it to rebuild after a database reset; the weekly and
// monthly sync is `daad:check` and `daad:reread`. A saved page whose id is not in the accepted
// list (a program DAAD dropped) is skipped. Writes _inbox/daad/import-report.json. One page that
// cannot be read never stops the run: it is skipped and listed in the report. The readings of the
// admission texts (_inbox/daad/readings/, GM-28e) are applied as in every sync.
import 'dotenv/config';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { parseDaadPage } from '../src/daad/daad.parser';
import {
  applyReading,
  loadReadings,
  ReadingState,
} from '../src/daad/daad.reading';
import { syncDaadProgram, SyncOutcome } from '../src/daad/daad.sync';
import { buildTagIndex, DaadTags, topicsFor } from '../src/daad/daad.topics';

// app/api/prisma -> the repo root, where _inbox/ lives
const DIR = join(__dirname, '..', '..', '..', '_inbox', 'daad');
const readJson = <T>(file: string): T =>
  JSON.parse(readFileSync(join(DIR, file), 'utf8')) as T;

interface ManifestRow {
  id: number;
  url: string;
  fetchedAt: string;
  sha256: string;
}
interface ListFile {
  scopes: Record<string, unknown> & {
    engineering: Array<{ id: number; subject: string }>;
    computer_science: Array<{ id: number; subject: string }>;
  };
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const limitArg = process.argv.indexOf('--limit');
  const limit = limitArg > -1 ? Number(process.argv[limitArg + 1]) : Infinity;

  // The last manifest row per id wins.
  const manifest = new Map<number, ManifestRow>();
  for (const row of readJson<ManifestRow[]>('manifest.json')) {
    manifest.set(row.id, row);
  }
  const list = readJson<ListFile>('list.json');
  const tags = buildTagIndex(readJson<DaadTags>('tags.json'));
  const readings = loadReadings(join(DIR, 'readings'));
  const readingStates: Record<ReadingState, number> = {
    none: 0,
    applied: 0,
    stale: 0,
    invalid: 0,
  };
  const readingProblems: string[] = [];
  const mainSubject = new Map<number, string>();
  for (const entry of [
    ...list.scopes.engineering,
    ...list.scopes.computer_science,
  ]) {
    mainSubject.set(entry.id, entry.subject);
  }

  const prisma = dryRun
    ? null
    : new PrismaClient({
        adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
      });
  const universityCache = new Map<string, string>();

  const outcomes: Record<SyncOutcome | 'failed', number> = {
    created: 0,
    updated: 0,
    skipped_protected: 0,
    failed: 0,
  };
  const failed: Array<{ id: number; reason: string }> = [];
  const problems: string[] = [];
  const unmapped: string[] = [];
  const counts = { fees: 0, requirements: 0, deadlines: 0 };
  const notInList: number[] = [];

  try {
    for (const row of [...manifest.values()].slice(0, limit)) {
      if (!mainSubject.has(row.id)) {
        notInList.push(row.id);
        continue;
      }
      try {
        const html = readFileSync(
          join(DIR, 'detail', `${row.id}.html`),
          'utf8',
        );
        const contentHash = createHash('sha256').update(html).digest('hex');
        if (contentHash !== row.sha256) {
          problems.push(
            `${row.id}: the saved page differs from the manifest; the file's own hash is stored`,
          );
        }
        const parsed = parseDaadPage(html, `${row.id}.html`);
        problems.push(...parsed.problems);
        if (!parsed.name || !parsed.universityName || parsed.quote === null) {
          throw new Error('name, university or program quote missing');
        }
        const topics = topicsFor({
          id: row.id,
          name: parsed.name,
          mainSubject: mainSubject.get(row.id),
          tags,
        });
        if (topics.category === null)
          throw new Error(topics.unmapped.join('; '));
        unmapped.push(...topics.unmapped.map((u) => `${row.id}: ${u}`));

        const reading = readings.get(row.id);
        const read = applyReading(parsed, reading);
        readingStates[read.state]++;
        if (read.errors.length > 0)
          readingProblems.push(`${row.id}: ${read.errors.join('; ')}`);

        counts.fees += parsed.fees.length;
        counts.requirements += parsed.requirements.length;
        counts.deadlines += parsed.deadlines.length;
        if (prisma) {
          const outcome = await syncDaadProgram(
            prisma,
            {
              id: row.id,
              url: row.url,
              fetchedAt: new Date(row.fetchedAt),
              contentHash,
              parsed,
              topics,
              reading,
            },
            universityCache,
          );
          outcomes[outcome]++;
        }
      } catch (error) {
        outcomes.failed++;
        failed.push({
          id: row.id,
          reason: error instanceof Error ? error.message : String(error),
        });
      }
    }

    // Programs in the database that came from DAAD but are no longer in the pull: reported, not
    // deleted (a program may be gone from DAAD for a year and come back).
    let missingFromPull: string[] = [];
    if (prisma) {
      const inDb = await prisma.program.findMany({
        where: {
          daadRef: { not: null },
          source: { contentHash: { not: 'manual-entry' } },
        },
        select: { daadRef: true, name: true },
      });
      missingFromPull = inDb
        .filter((p) => !manifest.has(Number(p.daadRef)))
        .map((p) => `${p.daadRef} ${p.name}`);
    }

    const report = {
      at: new Date().toISOString(),
      dryRun,
      pages: manifest.size,
      outcomes,
      factsParsed: counts,
      readings: readingStates,
      readingProblems,
      failed,
      problems,
      unmapped,
      notInList,
      missingFromPull,
    };
    writeFileSync(
      join(DIR, 'import-report.json'),
      JSON.stringify(report, null, 2),
    );
    console.log(
      `${dryRun ? 'Dry run' : 'Import'}: ${JSON.stringify(outcomes)}; facts parsed ${JSON.stringify(counts)}; ` +
        `readings ${JSON.stringify(readingStates)}; ` +
        `${problems.length} problem(s), ${failed.length} failed page(s), ${missingFromPull.length} missing from the pull. ` +
        `Report: _inbox/daad/import-report.json`,
    );
  } finally {
    await prisma?.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
