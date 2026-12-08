// The repeatable DAAD sync (GM-28d). Every run does the same four things:
//   1. SNAPSHOT: save what DAAD sent, under _inbox/daad/runs/<time>-<kind>/;
//   2. DIFF: compare it with what we accepted before (daad.diff.ts);
//   3. GUARD: refuse the whole run if the answer is not believable (daad.guard.ts);
//   4. APPLY: change only programs nobody has worked on; everything else waits as a pending change.
// Each run is logged in daad_sync_run, each change in daad_change, also when nothing was applied.
//
// Files in _inbox/daad/ (never committed): list.json, tags.json, manifest.json and detail/<id>.html
// are the ACCEPTED state, the one the database cites. A run only replaces them after it passed the
// guard, and only for the programs it applied.
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import {
  DaadChangeKind,
  DaadRunKind,
  DaadRunStatus,
  Prisma,
  PrismaClient,
} from '../generated/prisma/client';
import {
  diffList,
  diffProgram,
  diffTopics,
  FieldChange,
  stable,
} from './daad.diff';
import {
  DaadClient,
  DaadTagsFile,
  DEFAULT_BASE_URL,
  detailPath,
  fetchTags,
  ListRow,
  SCOPES,
  TreeNode,
} from './daad.fetch';
import {
  checkList,
  checkPage,
  checkPageRun,
  checkTagCoverage,
  lostBlocks,
} from './daad.guard';
import { parseDaadPage, ParsedProgram } from './daad.parser';
import { applyReading, loadReadings, ReadingIndex } from './daad.reading';
import {
  PROTECTION_SELECT,
  protectedBecause,
  syncDaadProgram,
} from './daad.sync';
import {
  buildTagIndex,
  ProgramTopics,
  TagIndex,
  topicsFor,
} from './daad.topics';

export interface SyncContext {
  prisma: PrismaClient;
  client: DaadClient;
  // _inbox/daad
  dir: string;
  // _inbox/daad_eng_cs_filter_tree.json
  treeFile: string;
  log: (message: string) => void;
  now?: () => Date;
}

interface ListFile {
  fetchedAt: string;
  scopes: Record<string, ListRow[]>;
}

interface ManifestRow {
  id: number;
  url: string;
  fetchedAt: string;
  status: number;
  bytes: number;
  sha256: string;
}

export interface RunResult {
  runId: string;
  status: DaadRunStatus;
  refusals: string[];
  counts: Record<string, unknown>;
  reportFile: string;
}

// ---- small file helpers ------------------------------------------------------------------------

const readJson = <T>(file: string): T =>
  JSON.parse(readFileSync(file, 'utf8')) as T;
const writeJson = (file: string, value: unknown) =>
  writeFileSync(file, JSON.stringify(value, null, 2));
export const sha256 = (text: string) =>
  createHash('sha256').update(text).digest('hex');
// The address we cite is always DAAD's public one, also when a test serves the page.
export const publicUrl = (id: number) => DEFAULT_BASE_URL + detailPath(id);
const stamp = (d: Date) => d.toISOString().replace(/[:.]/g, '-');
// GM-28e: the readings of the admission texts, applied on every sync (daad.reading.ts).
export const readingsDir = (dir: string) => join(dir, 'readings');
const readingsOf = (dir: string): ReadingIndex =>
  loadReadings(readingsDir(dir));

export function tryParse(html: string, id: number): ParsedProgram | null {
  try {
    return parseDaadPage(html, `${id}.html`);
  } catch {
    return null;
  }
}

function mainSubjects(list: ListFile): Map<number, string> {
  const out = new Map<number, string>();
  for (const rows of Object.values(list.scopes)) {
    if (!Array.isArray(rows)) continue;
    for (const row of rows) if (row.subject) out.set(row.id, row.subject);
  }
  return out;
}

export function readManifest(dir: string): Map<number, ManifestRow> {
  const file = join(dir, 'manifest.json');
  const map = new Map<number, ManifestRow>();
  if (existsSync(file)) {
    for (const row of readJson<ManifestRow[]>(file)) map.set(row.id, row);
  }
  return map;
}
const writeManifest = (dir: string, manifest: Map<number, ManifestRow>) =>
  writeJson(join(dir, 'manifest.json'), [...manifest.values()]);

// Makes a fetched page the accepted one: the file the database now cites.
function acceptPage(
  dir: string,
  manifest: Map<number, ManifestRow>,
  id: number,
  html: string,
  fetchedAt: Date,
) {
  mkdirSync(join(dir, 'detail'), { recursive: true });
  writeFileSync(join(dir, 'detail', `${id}.html`), html);
  manifest.set(id, {
    id,
    url: publicUrl(id),
    fetchedAt: fetchedAt.toISOString(),
    status: 200,
    bytes: Buffer.byteLength(html),
    sha256: sha256(html),
  });
}

// ---- run log ---------------------------------------------------------------------------------

// The run row is written FIRST, as 'failed', so a crash halfway leaves a visible failed run.
async function startRun(
  ctx: SyncContext,
  kind: DaadRunKind,
  snapshotDir: string,
) {
  return ctx.prisma.daadSyncRun.create({
    data: {
      kind,
      status: 'failed',
      startedAt: (ctx.now ?? (() => new Date()))(),
      snapshotDir,
    },
    select: { id: true },
  });
}

async function finishRun(
  ctx: SyncContext,
  runId: string,
  status: DaadRunStatus,
  counts: Record<string, unknown>,
  refusals: string[],
  reportFile: string,
  report: Record<string, unknown>,
): Promise<RunResult> {
  await ctx.prisma.daadSyncRun.update({
    where: { id: runId },
    data: {
      status,
      finishedAt: new Date(),
      counts: counts as Prisma.InputJsonObject,
      refusals,
    },
  });
  writeJson(reportFile, { runId, status, refusals, counts, ...report });
  return { runId, status, refusals, counts, reportFile };
}

const asJson = (value: unknown) =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

// A pending change is created once: if the same difference is already pending, or a person already
// dismissed exactly this difference, it is not added again (no weekly repeats of the same news).
async function addChange(
  prisma: PrismaClient,
  data: {
    runId: string;
    daadRef: string;
    programId: string | null;
    kind: DaadChangeKind;
    status: 'applied' | 'pending';
    changes: unknown;
    reason?: string;
  },
): Promise<boolean> {
  if (data.status === 'pending') {
    const earlier = await prisma.daadChange.findMany({
      where: {
        daadRef: data.daadRef,
        kind: data.kind,
        status: { in: ['pending', 'dismissed'] },
      },
      select: { changes: true },
    });
    const same = stable(data.changes);
    if (earlier.some((e) => stable(e.changes) === same)) return false;
  }
  await prisma.daadChange.create({
    data: {
      runId: data.runId,
      daadRef: data.daadRef,
      programId: data.programId,
      kind: data.kind,
      status: data.status,
      changes: asJson(data.changes),
      reason: data.reason ?? null,
    },
  });
  return true;
}

// ---- weekly: the list check ------------------------------------------------------------------

// The counts per scope of the last accepted list: from the last accepted run, or (first run) from
// the accepted list.json.
async function previousCounts(
  ctx: SyncContext,
): Promise<Record<string, number> | null> {
  const last = await ctx.prisma.daadSyncRun.findFirst({
    where: { kind: 'list', status: 'accepted' },
    orderBy: { startedAt: 'desc' },
    select: { counts: true },
  });
  const scopes = (last?.counts as { scopes?: Record<string, number> } | null)
    ?.scopes;
  if (scopes) return scopes;
  const file = join(ctx.dir, 'list.json');
  if (!existsSync(file)) return null;
  const list = readJson<ListFile>(file);
  const out: Record<string, number> = {};
  for (const scope of SCOPES) {
    const rows = list.scopes[scope.name];
    if (Array.isArray(rows)) out[scope.name] = rows.length;
  }
  return out;
}

export async function runListCheck(
  ctx: SyncContext,
  options: { dryRun: boolean },
): Promise<RunResult> {
  const now = (ctx.now ?? (() => new Date()))();
  const snapName = `${stamp(now)}-list`;
  const snap = join(ctx.dir, 'runs', snapName);
  mkdirSync(join(snap, 'detail'), { recursive: true });
  const reportFile = join(snap, 'report.json');
  const run = await startRun(ctx, 'list', snapName);

  try {
    // 1. Snapshot: the two filters and the tags.
    const list: ListFile = { fetchedAt: now.toISOString(), scopes: {} };
    const scopeResults: Array<{
      name: string;
      numResults: number;
      rows: number;
    }> = [];
    const listed = new Map<number, ListRow>();
    for (const scope of SCOPES) {
      const answer = await ctx.client.search(scope.query);
      list.scopes[scope.name] = answer.courses;
      scopeResults.push({
        name: scope.name,
        numResults: answer.numResults,
        rows: answer.courses.length,
      });
      for (const row of answer.courses) listed.set(row.id, row);
      ctx.log(`${scope.name}: ${answer.numResults} programs`);
    }
    const tags = await fetchTags(
      ctx.client,
      readJson<TreeNode[]>(ctx.treeFile),
    );
    const tagIndex = buildTagIndex(tags);
    writeJson(join(snap, 'list.json'), list);
    writeJson(join(snap, 'tags.json'), tags);

    // 2. Diff against the database.
    const known = await ctx.prisma.program.findMany({
      where: { daadRef: { not: null } },
      select: {
        id: true,
        daadRef: true,
        name: true,
        delistedAt: true,
        ...PROTECTION_SELECT,
      },
    });
    const byRef = new Map(known.map((p) => [Number(p.daadRef), p]));
    const diff = diffList(
      known.map((p) => ({
        daadRef: Number(p.daadRef),
        delisted: p.delistedAt !== null,
      })),
      listed.keys(),
    );

    // 3. Guard.
    const refusals = [
      ...checkList({
        scopes: scopeResults,
        previousCounts: await previousCounts(ctx),
        shownCount: known.filter((p) => p.delistedAt === null).length,
        removedCount: diff.removed.length,
      }),
      ...checkTagCoverage(listed.keys(), (id) => tagIndex.get(id)?.areas ?? []),
    ];

    // New programs: their pages are fetched now (only if the list itself is believable).
    const subjects = mainSubjects(list);
    const newPages: Array<{
      id: number;
      html: string;
      parsed: ParsedProgram;
      topics: ProgramTopics;
    }> = [];
    const unreadable: string[] = [];
    if (refusals.length === 0) {
      for (const id of diff.added) {
        const { status, body } = await ctx.client.detailPage(id);
        if (status !== 200) {
          unreadable.push(`${id}: HTTP ${status}`);
          continue;
        }
        writeFileSync(join(snap, 'detail', `${id}.html`), body);
        const parsed = tryParse(body, id);
        const problem = checkPage(id, body, parsed);
        if (problem || !parsed) {
          unreadable.push(problem ?? `${id}: unreadable`);
          continue;
        }
        const topics = topicsFor({
          id,
          name: parsed.name,
          mainSubject: subjects.get(id),
          tags: tagIndex,
        });
        if (topics.category === null) {
          unreadable.push(`${id}: ${topics.unmapped.join('; ')}`);
          continue;
        }
        newPages.push({ id, html: body, parsed, topics });
      }
    }

    const counts = {
      scopes: Object.fromEntries(
        scopeResults.map((s) => [s.name, s.numResults]),
      ),
      listed: listed.size,
      added: diff.added.length,
      removed: diff.removed.length,
      returned: diff.returned.length,
      unreadable: unreadable.length,
    };
    const named = (ids: number[]) =>
      ids.map((id) =>
        `${id} ${byRef.get(id)?.name ?? listed.get(id)?.courseName ?? ''}`.trim(),
      );
    const report = {
      added: diff.added.map(
        (id) =>
          `${id} ${listed.get(id)?.courseName ?? ''} (${listed.get(id)?.academy ?? ''})`,
      ),
      removed: named(diff.removed),
      returned: named(diff.returned),
      unreadable,
      notInFilters: [] as string[],
    };

    if (refusals.length > 0) {
      ctx.log(`REFUSED: ${refusals.join(' | ')}`);
      return finishRun(
        ctx,
        run.id,
        'refused',
        counts,
        refusals,
        reportFile,
        report,
      );
    }
    if (options.dryRun) {
      return finishRun(ctx, run.id, 'dry_run', counts, [], reportFile, report);
    }

    // 4. Apply.
    const manifest = readManifest(ctx.dir);
    const applied = { created: 0, hidden: 0, shownAgain: 0, pending: 0 };
    for (const page of newPages) {
      await syncDaadProgram(ctx.prisma, {
        id: page.id,
        url: publicUrl(page.id),
        fetchedAt: now,
        contentHash: sha256(page.html),
        parsed: page.parsed,
        topics: page.topics,
      });
      acceptPage(ctx.dir, manifest, page.id, page.html, now);
      const program = await ctx.prisma.program.findUniqueOrThrow({
        where: { daadRef: String(page.id) },
        select: { id: true },
      });
      await addChange(ctx.prisma, {
        runId: run.id,
        daadRef: String(page.id),
        programId: program.id,
        kind: 'new',
        status: 'applied',
        changes: {
          name: page.parsed.name,
          university: page.parsed.universityName,
        },
      });
      applied.created++;
    }
    writeManifest(ctx.dir, manifest);

    // Gone and back: hiding and showing again, never deleting. A protected program waits.
    for (const [ids, kind, delistedAt] of [
      [diff.removed, 'removed', now],
      [diff.returned, 'returned', null],
    ] as const) {
      for (const ref of ids) {
        const program = byRef.get(ref);
        if (!program) continue;
        const reasons = protectedBecause(program);
        if (reasons.length > 0) {
          if (
            await addChange(ctx.prisma, {
              runId: run.id,
              daadRef: String(ref),
              programId: program.id,
              kind,
              status: 'pending',
              changes: { name: program.name },
              reason: `protected: ${reasons.join(', ')}`,
            })
          ) {
            applied.pending++;
          }
          continue;
        }
        await ctx.prisma.program.update({
          where: { id: program.id },
          data: { delistedAt },
        });
        await addChange(ctx.prisma, {
          runId: run.id,
          daadRef: String(ref),
          programId: program.id,
          kind,
          status: 'applied',
          changes: { name: program.name },
        });
        if (kind === 'removed') applied.hidden++;
        else applied.shownAgain++;
      }
    }

    // The new list and tags become the accepted ones (topics for the page re-read come from here).
    writeJson(join(ctx.dir, 'list.json'), list);
    writeJson(join(ctx.dir, 'tags.json'), tags);
    ctx.log(`Applied: ${JSON.stringify(applied)}`);
    return finishRun(
      ctx,
      run.id,
      'accepted',
      { ...counts, applied },
      [],
      reportFile,
      report,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await finishRun(ctx, run.id, 'failed', {}, [message], reportFile, {});
    throw error;
  }
}

// ---- monthly: the page re-read ---------------------------------------------------------------

export function acceptedTopicsSource(dir: string): {
  tagIndex: TagIndex;
  subjects: Map<number, string>;
} {
  return {
    tagIndex: buildTagIndex(readJson<DaadTagsFile>(join(dir, 'tags.json'))),
    subjects: mainSubjects(readJson<ListFile>(join(dir, 'list.json'))),
  };
}

export async function runPageReread(
  ctx: SyncContext,
  options: {
    dryRun: boolean;
    fromRunId?: string;
    acceptMassChange?: boolean;
    limit?: number;
  },
): Promise<RunResult> {
  const now = (ctx.now ?? (() => new Date()))();
  // Re-applying an earlier snapshot reads its pages from its folder, fetching nothing.
  let pagesDir: string;
  let snapName: string;
  if (options.fromRunId) {
    const from = await ctx.prisma.daadSyncRun.findUnique({
      where: { id: options.fromRunId },
    });
    if (!from || from.kind !== 'pages') {
      throw new Error(`No page re-read run with id ${options.fromRunId}`);
    }
    snapName = from.snapshotDir;
    pagesDir = join(ctx.dir, 'runs', snapName, 'detail');
  } else {
    snapName = `${stamp(now)}-pages`;
    pagesDir = join(ctx.dir, 'runs', snapName, 'detail');
    mkdirSync(pagesDir, { recursive: true });
  }
  const reportDir = join(ctx.dir, 'runs', `${stamp(now)}-pages-report`);
  mkdirSync(reportDir, { recursive: true });
  const reportFile = join(reportDir, 'report.json');
  const run = await startRun(ctx, 'pages', snapName);

  try {
    const { tagIndex, subjects } = acceptedTopicsSource(ctx.dir);
    const readings = readingsOf(ctx.dir);
    const programs = (
      await ctx.prisma.program.findMany({
        where: { daadRef: { not: null }, delistedAt: null },
        orderBy: { daadRef: 'asc' },
        select: {
          id: true,
          daadRef: true,
          name: true,
          category: true,
          specialties: true,
          subjectGroup: true,
          areaOfStudy: true,
          subjects: true,
          ...PROTECTION_SELECT,
        },
      })
    ).slice(0, options.limit ?? Infinity);

    const unreadable: string[] = [];
    const changed: Array<{
      program: (typeof programs)[number];
      id: number;
      html: string;
      parsed: ParsedProgram;
      before: ParsedProgram | null;
      topics: ProgramTopics;
      changes: FieldChange[];
    }> = [];

    let done = 0;
    for (const program of programs) {
      const id = Number(program.daadRef);
      const file = join(pagesDir, `${id}.html`);
      let html: string;
      if (options.fromRunId) {
        if (!existsSync(file)) {
          unreadable.push(`${id}: not in that snapshot`);
          continue;
        }
        html = readFileSync(file, 'utf8');
      } else {
        const { status, body } = await ctx.client.detailPage(id);
        if (status !== 200) {
          unreadable.push(`${id}: HTTP ${status}`);
          continue;
        }
        html = body;
        writeFileSync(file, html);
      }
      if (++done % 50 === 0) ctx.log(`...${done} of ${programs.length} pages`);

      const parsed = tryParse(html, id);
      const problem = checkPage(id, html, parsed);
      if (problem || !parsed) {
        unreadable.push(problem ?? `${id}: unreadable`);
        continue;
      }
      const topics = topicsFor({
        id,
        name: parsed.name,
        mainSubject: subjects.get(id),
        tags: tagIndex,
      });
      if (topics.category === null) {
        unreadable.push(`${id}: ${topics.unmapped.join('; ')}`);
        continue;
      }
      const acceptedFile = join(ctx.dir, 'detail', `${id}.html`);
      const before = existsSync(acceptedFile)
        ? tryParse(readFileSync(acceptedFile, 'utf8'), id)
        : null;
      const changes = before
        ? diffProgram(before, parsed)
        : [
            {
              field: 'page',
              before: null,
              after: 'no accepted copy yet',
              wordingOnly: false,
            },
          ];
      changes.push(...diffTopics(program, topics));
      if (changes.length > 0) {
        changed.push({ program, id, html, parsed, before, topics, changes });
      }
    }

    // A changed admission text makes its reading stale: the program falls back to the parser's rows
    // until someone reads the new text. Listed so that reading can be done.
    const readingsStale = changed
      .filter((c) =>
        ['stale', 'invalid'].includes(
          applyReading(c.parsed, readings.get(c.id)).state,
        ),
      )
      .map((c) => `${c.id} ${c.program.name}`);

    const refusals = checkPageRun({
      total: programs.length,
      changed: changed.length,
      unreadable: unreadable.length,
      acceptMassChange: options.acceptMassChange ?? false,
    });
    const counts = {
      pages: programs.length,
      changed: changed.length,
      wordingOnly: changed.filter((c) => c.changes.every((x) => x.wordingOnly))
        .length,
      unreadable: unreadable.length,
      readingsStale: readingsStale.length,
      fromRun: options.fromRunId ?? null,
    };
    const report = {
      changed: changed.map((c) => ({
        daadRef: c.id,
        name: c.program.name,
        fields: c.changes.map((x) =>
          x.wordingOnly ? `${x.field} (wording)` : x.field,
        ),
      })),
      unreadable,
      readingsStale,
    };

    if (refusals.length > 0) {
      ctx.log(`REFUSED: ${refusals.join(' | ')}`);
      return finishRun(
        ctx,
        run.id,
        'refused',
        counts,
        refusals,
        reportFile,
        report,
      );
    }
    if (options.dryRun) {
      return finishRun(ctx, run.id, 'dry_run', counts, [], reportFile, report);
    }

    const manifest = readManifest(ctx.dir);
    const applied = { updated: 0, pending: 0 };
    for (const c of changed) {
      const reasons = protectedBecause(c.program);
      const lost = c.before ? lostBlocks(c.before, c.parsed) : [];
      let reason: string | null =
        reasons.length > 0
          ? `protected: ${reasons.join(', ')}`
          : lost.length > 0
            ? `the page lost its ${lost.join(', ')}: check the page before applying`
            : null;
      if (reason === null) {
        const outcome = await syncDaadProgram(ctx.prisma, {
          id: c.id,
          url: publicUrl(c.id),
          fetchedAt: now,
          contentHash: sha256(c.html),
          parsed: c.parsed,
          topics: c.topics,
          reading: readings.get(c.id),
        });
        // Someone marked it checked while we were reading: it waits after all.
        if (outcome === 'skipped_protected')
          reason = 'protected while the run was going';
      }
      if (reason !== null) {
        if (
          await addChange(ctx.prisma, {
            runId: run.id,
            daadRef: String(c.id),
            programId: c.program.id,
            kind: 'changed',
            status: 'pending',
            changes: c.changes,
            reason,
          })
        ) {
          applied.pending++;
        }
        continue;
      }
      acceptPage(ctx.dir, manifest, c.id, c.html, now);
      await addChange(ctx.prisma, {
        runId: run.id,
        daadRef: String(c.id),
        programId: c.program.id,
        kind: 'changed',
        status: 'applied',
        changes: c.changes,
      });
      applied.updated++;
    }
    writeManifest(ctx.dir, manifest);
    ctx.log(`Applied: ${JSON.stringify(applied)}`);
    return finishRun(
      ctx,
      run.id,
      'accepted',
      { ...counts, applied },
      [],
      reportFile,
      report,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await finishRun(ctx, run.id, 'failed', {}, [message], reportFile, {});
    throw error;
  }
}

// ---- pending changes: a person decides -----------------------------------------------------------

export async function listPending(prisma: PrismaClient) {
  return prisma.daadChange.findMany({
    where: { status: 'pending' },
    orderBy: { createdAt: 'asc' },
    include: { program: { select: { name: true } } },
  });
}

export async function dismissChange(prisma: PrismaClient, changeId: string) {
  const change = await prisma.daadChange.findUniqueOrThrow({
    where: { id: changeId },
  });
  if (change.status !== 'pending')
    throw new Error(`Change ${changeId} is ${change.status}, not pending`);
  await prisma.daadChange.update({
    where: { id: changeId },
    data: { status: 'dismissed', decidedAt: new Date() },
  });
}

// Applying a pending change is the person's decision, with one limit: a CHANGED fact on a
// protected program is never written from the DAAD summary (that would replace researched facts
// with thinner ones). Update that program by hand, then dismiss the change.
export async function applyChange(
  ctx: SyncContext,
  changeId: string,
): Promise<string> {
  const change = await ctx.prisma.daadChange.findUniqueOrThrow({
    where: { id: changeId },
    include: {
      run: { select: { snapshotDir: true } },
      program: { select: { id: true, ...PROTECTION_SELECT } },
    },
  });
  if (change.status !== 'pending')
    throw new Error(`Change ${changeId} is ${change.status}, not pending`);
  if (!change.program)
    throw new Error(
      `Program ${change.daadRef} no longer exists: dismiss the change`,
    );
  const now = (ctx.now ?? (() => new Date()))();

  if (change.kind === 'removed' || change.kind === 'returned') {
    await ctx.prisma.program.update({
      where: { id: change.program.id },
      data: { delistedAt: change.kind === 'removed' ? now : null },
    });
  } else if (change.kind === 'changed') {
    const reasons = protectedBecause(change.program);
    if (reasons.length > 0) {
      throw new Error(
        `${change.daadRef} is protected (${reasons.join(', ')}): update it by hand, then run --dismiss ${changeId}`,
      );
    }
    const id = Number(change.daadRef);
    const html = readFileSync(
      join(ctx.dir, 'runs', change.run.snapshotDir, 'detail', `${id}.html`),
      'utf8',
    );
    const parsed = tryParse(html, id);
    const problem = checkPage(id, html, parsed);
    if (problem || !parsed) throw new Error(problem ?? `${id}: unreadable`);
    const { tagIndex, subjects } = acceptedTopicsSource(ctx.dir);
    const topics = topicsFor({
      id,
      name: parsed.name,
      mainSubject: subjects.get(id),
      tags: tagIndex,
    });
    if (topics.category === null)
      throw new Error(`${id}: ${topics.unmapped.join('; ')}`);
    await syncDaadProgram(ctx.prisma, {
      id,
      url: publicUrl(id),
      fetchedAt: now,
      contentHash: sha256(html),
      parsed,
      topics,
      reading: readingsOf(ctx.dir).get(id),
    });
    const manifest = readManifest(ctx.dir);
    acceptPage(ctx.dir, manifest, id, html, now);
    writeManifest(ctx.dir, manifest);
  } else {
    throw new Error(`A '${change.kind}' change is never pending`);
  }
  await ctx.prisma.daadChange.update({
    where: { id: changeId },
    data: { status: 'applied', decidedAt: now },
  });
  return `${change.kind} applied for ${change.daadRef}`;
}

// ---- deleting programs that are out of scope ---------------------------------------------------

export interface DeletePlan {
  toDelete: Array<{
    daadRef: string;
    name: string;
    university: string;
    facts: number;
    shortlists: number;
    extractions: number;
  }>;
  refused: string[];
  notFound: string[];
  universitiesLeftEmpty: string[];
}

// Deletes programs for good, only on `confirm`. Refuses any id that is in DAAD's filters right now
// (asked live) and any protected program. One transaction: a half-deleted program cannot happen.
export async function deletePrograms(
  ctx: SyncContext,
  refs: number[],
  options: { confirm: boolean },
): Promise<DeletePlan> {
  const live = new Set<number>();
  for (const scope of SCOPES) {
    for (const row of (await ctx.client.search(scope.query)).courses)
      live.add(row.id);
  }
  const programs = await ctx.prisma.program.findMany({
    where: { daadRef: { in: refs.map(String) } },
    select: {
      id: true,
      daadRef: true,
      name: true,
      sourceId: true,
      universityId: true,
      university: { select: { name: true } },
      fees: { select: { sourceId: true } },
      requirements: { select: { sourceId: true } },
      deadlines: { select: { sourceId: true } },
      _count: { select: { shortlists: true, extractions: true } },
      ...PROTECTION_SELECT,
    },
  });
  const plan: DeletePlan = {
    toDelete: [],
    refused: [],
    notFound: [],
    universitiesLeftEmpty: [],
  };
  const found = new Set(programs.map((p) => Number(p.daadRef)));
  plan.notFound = refs.filter((r) => !found.has(r)).map(String);
  const doomed = programs.filter((p) => {
    const ref = Number(p.daadRef);
    if (live.has(ref)) {
      plan.refused.push(`${ref} ${p.name}: is in DAAD's filters right now`);
      return false;
    }
    const reasons = protectedBecause(p);
    if (reasons.length > 0) {
      plan.refused.push(`${ref} ${p.name}: protected (${reasons.join(', ')})`);
      return false;
    }
    return true;
  });
  plan.toDelete = doomed.map((p) => ({
    daadRef: p.daadRef ?? '',
    name: p.name,
    university: p.university.name,
    facts: p.fees.length + p.requirements.length + p.deadlines.length,
    shortlists: p._count.shortlists,
    extractions: p._count.extractions,
  }));
  const doomedIds = new Set(doomed.map((p) => p.id));
  const universityIds = [...new Set(doomed.map((p) => p.universityId))];
  const stillUsed = await ctx.prisma.program.groupBy({
    by: ['universityId'],
    where: {
      universityId: { in: universityIds },
      id: { notIn: [...doomedIds] },
    },
  });
  const used = new Set(stillUsed.map((u) => u.universityId));
  const emptyUniversities = universityIds.filter((u) => !used.has(u));
  plan.universitiesLeftEmpty = doomed
    .filter((p) => emptyUniversities.includes(p.universityId))
    .map((p) => p.university.name)
    .filter((n, i, all) => all.indexOf(n) === i);

  if (!options.confirm || doomed.length === 0) return plan;

  const ids = [...doomedIds];
  const sourceIds = doomed.flatMap((p) => [
    p.sourceId,
    ...p.fees.map((f) => f.sourceId),
    ...p.requirements.map((r) => r.sourceId),
    ...p.deadlines.map((d) => d.sourceId),
  ]);
  await ctx.prisma.$transaction(async (tx) => {
    await tx.fee.deleteMany({ where: { programId: { in: ids } } });
    await tx.requirement.deleteMany({ where: { programId: { in: ids } } });
    await tx.deadline.deleteMany({ where: { programId: { in: ids } } });
    // Shortlists, program documents and extractions go with the program (cascade); change history
    // stays with the daadRef (programId becomes null).
    await tx.program.deleteMany({ where: { id: { in: ids } } });
    // Only sources nothing else cites any more.
    await tx.source.deleteMany({
      where: {
        id: { in: sourceIds },
        programs: { none: {} },
        fees: { none: {} },
        requirements: { none: {} },
        deadlines: { none: {} },
        documents: { none: {} },
        steps: { none: {} },
      },
    });
    await tx.university.deleteMany({
      where: { id: { in: emptyUniversities }, programs: { none: {} } },
    });
  });

  // The pages leave the accepted set, so `import:daad` after a reset does not bring them back.
  const removedDir = join(ctx.dir, 'removed');
  mkdirSync(removedDir, { recursive: true });
  const manifest = readManifest(ctx.dir);
  for (const p of doomed) {
    const ref = Number(p.daadRef);
    const page = join(ctx.dir, 'detail', `${ref}.html`);
    if (existsSync(page)) renameSync(page, join(removedDir, `${ref}.html`));
    manifest.delete(ref);
  }
  writeManifest(ctx.dir, manifest);
  writeJson(join(removedDir, `deleted-${stamp(new Date())}.json`), plan);
  return plan;
}
