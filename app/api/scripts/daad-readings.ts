// Reading DAAD's "Academic admission requirements" texts by hand (GM-28e).
//
//   npm run daad:readings -- --export --batch 3 [--size 50]    the next unread texts, to read
//   npm run daad:readings -- --export --batch 0 --ids 1,2,3    these texts (the pilot)
//   npm run daad:readings -- --check                           every reading against its text
//   npm run daad:readings -- --apply [--dry-run]               store them (through the sync)
//
// Files, all in _inbox/daad/readings/ (never committed):
//   todo/batch-NN.json   what --export wrote: id, name, the text and its hash
//   batch-NN*.json       the readings a person wrote (see daad.reading.ts for the shape)
//   apply-report.json    what --apply did
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyReading,
  hashAdmissionText,
  loadReadings,
  Reading,
  ReadingState,
} from '../src/daad/daad.reading';
import {
  acceptedTopicsSource,
  readingsDir,
  readManifest,
  sha256,
  tryParse,
} from '../src/daad/daad.run';
import {
  PROTECTION_SELECT,
  protectedBecause,
  syncDaadProgram,
} from '../src/daad/daad.sync';
import { topicsFor } from '../src/daad/daad.topics';
import { flag, option, runCommand } from './daad-context';

interface ListFile {
  scopes: Record<string, Array<{ id: number }>>;
}

runCommand(async (ctx) => {
  const dir = readingsDir(ctx.dir);
  const inScope = [
    ...new Set(
      Object.values(
        (
          JSON.parse(
            readFileSync(join(ctx.dir, 'list.json'), 'utf8'),
          ) as ListFile
        ).scopes,
      )
        .filter(Array.isArray)
        .flat()
        .map((row) => row.id),
    ),
  ].sort((a, b) => a - b);
  const page = (id: number) => {
    const html = readFileSync(join(ctx.dir, 'detail', `${id}.html`), 'utf8');
    const parsed = tryParse(html, id);
    if (!parsed) throw new Error(`${id}: the accepted page cannot be parsed`);
    return { html, parsed };
  };
  const readings = loadReadings(dir);

  // ---- export -------------------------------------------------------------------------------
  if (flag('--export')) {
    const batch = option('--batch');
    if (batch === undefined) throw new Error('--export needs --batch <number>');
    let ids: number[];
    const listed = option('--ids');
    if (listed) {
      ids = listed.split(',').map(Number);
    } else {
      // Protected programs are researched by hand; the sync never changes them, so no reading.
      const protectedRefs = new Set(
        (
          await ctx.prisma.program.findMany({
            where: { daadRef: { not: null } },
            select: { daadRef: true, ...PROTECTION_SELECT },
          })
        )
          .filter((p) => protectedBecause(p).length > 0)
          .map((p) => Number(p.daadRef)),
      );
      ids = inScope
        .filter((id) => !readings.has(id) && !protectedRefs.has(id))
        .slice(0, Number(option('--size') ?? 50));
    }
    const todo = ids.map((id) => {
      const { parsed } = page(id);
      return {
        daadRef: id,
        name: parsed.name,
        university: parsed.universityName,
        admissionTextHash: parsed.admissionText
          ? hashAdmissionText(parsed.admissionText)
          : null,
        admissionText: parsed.admissionText,
      };
    });
    mkdirSync(join(dir, 'todo'), { recursive: true });
    const file = join(dir, 'todo', `batch-${batch.padStart(2, '0')}.json`);
    writeFileSync(file, JSON.stringify(todo, null, 2));
    const left = inScope.filter((id) => !readings.has(id)).length - ids.length;
    console.log(
      `Wrote ${todo.length} texts to ${file}. About ${left} left after this batch.`,
    );
    return;
  }

  // ---- check and apply ----------------------------------------------------------------------
  const apply = flag('--apply');
  const dryRun = flag('--dry-run');
  if (!apply && !flag('--check')) {
    throw new Error('Say what to do: --export, --check or --apply');
  }
  const scope = new Set(inScope);
  const states: Record<ReadingState, number> = {
    none: 0,
    applied: 0,
    stale: 0,
    invalid: 0,
  };
  const problems: string[] = [];
  const topics = {
    gradeNumber: 0,
    gradeOther: 0,
    gradeUnclear: 0,
    greRequired: 0,
    greNotRequired: 0,
    greUnclear: 0,
    fieldCheckable: 0,
    fieldNotMapped: 0,
    ects: 0,
    tests: 0,
  };
  const count = (r: Reading) => {
    if (r.grade?.worstAllowedGermanGrade != null) topics.gradeNumber++;
    else if (r.grade?.status === 'yes') topics.gradeOther++;
    else if (r.grade) topics.gradeUnclear++;
    if (r.gre?.status === 'yes') topics.greRequired++;
    if (r.gre?.status === 'no') topics.greNotRequired++;
    if (r.gre?.status === 'unknown') topics.greUnclear++;
    if (r.degreeField?.acceptedFields.length) topics.fieldCheckable++;
    else if (r.degreeField) topics.fieldNotMapped++;
    if (r.ects) topics.ects++;
    topics.tests += r.admissionTests.length;
  };

  const { tagIndex, subjects } = acceptedTopicsSource(ctx.dir);
  const manifest = readManifest(ctx.dir);
  const outcomes = { created: 0, updated: 0, skipped_protected: 0 };
  for (const reading of readings.values()) {
    const id = reading.daadRef;
    if (!scope.has(id)) {
      problems.push(`${id}: not in DAAD's accepted list`);
      continue;
    }
    const { html, parsed } = page(id);
    const result = applyReading(parsed, reading);
    states[result.state]++;
    if (result.state !== 'applied') {
      problems.push(`${id} ${result.state}: ${result.errors.join('; ')}`);
      continue;
    }
    count(reading);
    if (!apply || dryRun) continue;
    const row = manifest.get(id);
    const programTopics = topicsFor({
      id,
      name: parsed.name,
      mainSubject: subjects.get(id),
      tags: tagIndex,
    });
    if (!row || programTopics.category === null) {
      problems.push(`${id}: no manifest row or no topic`);
      continue;
    }
    const outcome = await syncDaadProgram(ctx.prisma, {
      id,
      url: row.url,
      fetchedAt: new Date(row.fetchedAt),
      contentHash: sha256(html),
      parsed,
      topics: programTopics,
      reading,
    });
    outcomes[outcome]++;
  }

  const summary = {
    at: new Date().toISOString(),
    mode: apply ? (dryRun ? 'apply dry run' : 'apply') : 'check',
    readings: readings.size,
    states,
    topics,
    ...(apply && !dryRun && { outcomes }),
    problems,
  };
  if (apply && !dryRun) {
    writeFileSync(
      join(dir, 'apply-report.json'),
      JSON.stringify(summary, null, 2),
    );
  }
  console.log(
    JSON.stringify({ ...summary, problems: problems.length }, null, 2),
  );
  for (const p of problems) console.log(`  ${p}`);
  return problems.length > 0 ? 1 : 0;
});
