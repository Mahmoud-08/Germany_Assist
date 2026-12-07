import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { createDaadClient } from '../src/daad/daad.fetch';
import {
  deletePrograms,
  runListCheck,
  runPageReread,
  SyncContext,
} from '../src/daad/daad.run';

// The whole DAAD sync against a FAKE DAAD (a local HTTP server) and the test database (GM-28d).
// Files go to a temp folder, never to _inbox. Test programs use daadRefs 99100xx and are deleted
// afterwards; the 5 seeded programs take part as real protected programs and are never changed.

const TEST_IDS = Array.from({ length: 60 }, (_, i) => 9910001 + i);
const GONE = 9910060;
const NEW = 9910061;
const FEE_CHANGED = 9910001;
const FEES_LOST = 9910002;

// ---- a fake DAAD ------------------------------------------------------------------------------

// Line breaks between label and value, like the real pages: without them the page text glues
// "Teaching language" to "English" and the parser (rightly) finds no quote.
const field = (label: string, value: string) =>
  `\n<dt class="c-description-list__content">\n${label}\n</dt>\n<dd class="c-description-list__content">\n${value}\n</dd>\n`;

function page(id: number, tuition: string | null = '1,500 EUR'): string {
  const fees = tuition
    ? field(
        'Tuition fees per semester',
        `The following tuition fees apply for applicants from: non-EU countries <br><b>${tuition}</b>`,
      )
    : '';
  return `<html><body>
    <h2 class="c-banner-image__title"> International Programmes 2026/2027 </h2>
    <h2 class="c-detail-header__title"><span>Fake Program ${id}</span></h2>
    <h3 class="c-detail-header__subtitle"> Fake DAAD University <span class="c-detail-header__info"> • Fakestadt </span></h3>
    <dl class="c-description-list">
      ${field('Teaching language', '<ul><li>English</li></ul>')}
      ${field('Programme duration', '4 semesters')}
      ${fees}
    </dl>
    <a href="/deutschland/studienangebote/international-programmes/en/detail/${id}/">share</a>
    <!-- ${'padding '.repeat(3000)} -->
  </body></html>`;
}

interface FakeState {
  engineering: number[];
  cs: number[];
  pages: Map<number, string>; // overrides; otherwise page(id)
}

function startFakeDaad(state: FakeState): Promise<Server> {
  const rows = (ids: number[]) =>
    ids.map((id) => ({
      id,
      courseName: `Fake Program ${id}`,
      academy: 'Fake DAAD University',
      subject: null,
      link: `/detail/${id}/`,
    }));
  const answer = (ids: number[]) =>
    JSON.stringify({ numResults: ids.length, courses: rows(ids) });

  const server = createServer((req, res) => {
    const url = decodeURIComponent(req.url ?? '');
    const detail = url.match(/\/detail\/(\d+)\/$/);
    if (detail) {
      const id = Number(detail[1]);
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(state.pages.get(id) ?? page(id));
      return;
    }
    const all = [...state.engineering, ...state.cs];
    let ids: number[] = [];
    if (url.includes('subjectGroup[]=56')) ids = state.engineering;
    else if (url.includes('subjectGroup[]=193')) ids = state.cs;
    else if (url.includes('fos[]=226'))
      ids = all; // the one area in the fake tree
    else if (url.includes('tyi[]=1&')) ids = all; // all are universities
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(answer(ids));
  });
  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve(server)),
  );
}

// ---- the test -----------------------------------------------------------------------------------

describe('DAAD sync runs (e2e, fake DAAD, test database)', () => {
  let prisma: PrismaClient;
  let server: Server;
  let dir: string;
  let ctx: SyncContext;
  let seededRefs: number[];
  const state: FakeState = { engineering: [], cs: [], pages: new Map() };

  const testRefs = () => [...TEST_IDS, NEW, 9910062].map(String);

  const cleanUp = async () => {
    const programs = await prisma.program.findMany({
      where: { daadRef: { in: testRefs() } },
      select: {
        id: true,
        sourceId: true,
        fees: { select: { sourceId: true } },
        requirements: { select: { sourceId: true } },
        deadlines: { select: { sourceId: true } },
      },
    });
    const ids = programs.map((p) => p.id);
    await prisma.fee.deleteMany({ where: { programId: { in: ids } } });
    await prisma.requirement.deleteMany({ where: { programId: { in: ids } } });
    await prisma.deadline.deleteMany({ where: { programId: { in: ids } } });
    await prisma.program.deleteMany({ where: { id: { in: ids } } });
    await prisma.source.deleteMany({
      where: {
        id: {
          in: programs.flatMap((p) => [
            p.sourceId,
            ...[...p.fees, ...p.requirements, ...p.deadlines].map(
              (f) => f.sourceId,
            ),
          ]),
        },
      },
    });
    await prisma.university.deleteMany({
      where: { name: 'Fake DAAD University' },
    });
    await prisma.daadSyncRun.deleteMany({}); // its changes go with it (cascade)
  };

  const program = (ref: number) =>
    prisma.program.findUnique({
      where: { daadRef: String(ref) },
      include: { fees: true },
    });

  beforeAll(async () => {
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
    });
    await cleanUp();
    seededRefs = (
      await prisma.program.findMany({
        where: { daadRef: { not: null } },
        select: { daadRef: true },
      })
    ).map((p) => Number(p.daadRef));

    state.engineering = [...seededRefs, ...TEST_IDS.slice(0, 30)];
    state.cs = TEST_IDS.slice(30);
    server = await startFakeDaad(state);

    dir = mkdtempSync(join(tmpdir(), 'daad-e2e-'));
    const treeFile = join(dir, 'tree.json');
    writeFileSync(
      treeFile,
      JSON.stringify([
        {
          level: 2,
          name: 'Computer Science',
          parent: 'Mathematics, Natural Sciences',
          urlValue: 'fos[]=226',
        },
      ]),
    );
    ctx = {
      prisma,
      client: createDaadClient({
        baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
        delayMs: 0,
      }),
      dir,
      treeFile,
      log: () => undefined,
    };
  });

  afterAll(async () => {
    await cleanUp();
    await prisma.$disconnect();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('first list check: all 60 new programs are created, the seeded ones are untouched', async () => {
    const result = await runListCheck(ctx, { dryRun: false });
    expect(result.status).toBe('accepted');
    expect(result.counts).toMatchObject({ added: 60, removed: 0 });
    expect(
      await prisma.program.count({ where: { daadRef: { in: testRefs() } } }),
    ).toBe(60);
    expect((await program(FEE_CHANGED))?.fees[0].amount?.toString()).toBe(
      '1500',
    );
    // The accepted state is written: the next import or re-read starts from it.
    expect(existsSync(join(dir, 'detail', `${FEE_CHANGED}.html`))).toBe(true);
  });

  it('a dry run reports a new program but creates nothing', async () => {
    state.cs.push(9910062);
    const result = await runListCheck(ctx, { dryRun: true });
    expect(result.status).toBe('dry_run');
    expect(result.counts).toMatchObject({ added: 1 });
    expect(await program(9910062)).toBeNull();
    state.cs.pop();
  });

  it('second list check: one new, one gone (hidden, not deleted), a protected one waits', async () => {
    state.cs = [...state.cs.filter((id) => id !== GONE), NEW];
    const protectedRef = seededRefs[0];
    state.engineering = state.engineering.filter((id) => id !== protectedRef);

    const result = await runListCheck(ctx, { dryRun: false });
    expect(result.status).toBe('accepted');
    expect(result.counts).toMatchObject({ added: 1, removed: 2 });

    expect(await program(NEW)).not.toBeNull();
    expect((await program(GONE))?.delistedAt).not.toBeNull();
    // The protected program is NOT hidden: a pending change waits for a person.
    expect((await program(protectedRef))?.delistedAt).toBeNull();
    const pending = await prisma.daadChange.findMany({
      where: { daadRef: String(protectedRef), status: 'pending' },
    });
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({ kind: 'removed' });
    expect(pending[0].reason).toContain('protected');
    state.engineering.unshift(protectedRef);
  });

  it('page re-read: a new fee is applied, a page that lost its fees waits, protected ones wait', async () => {
    state.pages.set(FEE_CHANGED, page(FEE_CHANGED, '1,800 EUR'));
    state.pages.set(FEES_LOST, page(FEES_LOST, null));

    const result = await runPageReread(ctx, { dryRun: false });
    expect(result.status).toBe('accepted');

    expect((await program(FEE_CHANGED))?.fees[0].amount?.toString()).toBe(
      '1800',
    );
    const applied = await prisma.daadChange.findFirst({
      where: { daadRef: String(FEE_CHANGED), kind: 'changed' },
    });
    expect(applied).toMatchObject({ status: 'applied' });

    // Lost fees: not applied, the old fee stays.
    expect((await program(FEES_LOST))?.fees[0].amount?.toString()).toBe('1500');
    const lost = await prisma.daadChange.findFirst({
      where: { daadRef: String(FEES_LOST), kind: 'changed' },
    });
    expect(lost).toMatchObject({ status: 'pending' });
    expect(lost?.reason).toContain('lost its fees');

    // The seeded programs are protected: their differences wait, their rows are unchanged.
    // seededRefs[0] left the list in the run before, so the accepted tags give it no area: its page
    // is counted unreadable (no category is guessed) instead.
    const seededPending = await prisma.daadChange.count({
      where: {
        daadRef: { in: seededRefs.map(String) },
        kind: 'changed',
        status: 'pending',
      },
    });
    expect(seededPending).toBe(seededRefs.length - 1);
    expect(result.counts).toMatchObject({ unreadable: 1 });
  });

  it('a second re-read adds no duplicate pending changes', async () => {
    const before = await prisma.daadChange.count({
      where: { status: 'pending' },
    });
    const result = await runPageReread(ctx, { dryRun: false });
    expect(result.status).toBe('accepted');
    expect(
      await prisma.daadChange.count({ where: { status: 'pending' } }),
    ).toBe(before);
  });

  it('REFUSES a list where many programs suddenly disappear, and writes nothing', async () => {
    const saved = {
      ...state,
      engineering: [...state.engineering],
      cs: [...state.cs],
    };
    state.cs = state.cs.slice(0, 5);
    const hiddenBefore = await prisma.program.count({
      where: { delistedAt: { not: null } },
    });

    const result = await runListCheck(ctx, { dryRun: false });
    expect(result.status).toBe('refused');
    expect(result.refusals.join()).toContain('would disappear');
    expect(
      await prisma.program.count({ where: { delistedAt: { not: null } } }),
    ).toBe(hiddenBefore);

    state.engineering = saved.engineering;
    state.cs = saved.cs;
  });

  it('delete: refuses a program that is in the filters, deletes a gone one with its sources', async () => {
    const gone = await prisma.program.findUniqueOrThrow({
      where: { daadRef: String(GONE) },
      select: {
        id: true,
        sourceId: true,
        fees: { select: { sourceId: true } },
      },
    });

    const plan = await deletePrograms(ctx, [GONE, FEE_CHANGED], {
      confirm: false,
    });
    expect(plan.toDelete.map((p) => p.daadRef)).toEqual([String(GONE)]);
    expect(plan.refused.join()).toContain(`${FEE_CHANGED}`);
    expect(await program(GONE)).not.toBeNull(); // dry run: still there

    await deletePrograms(ctx, [GONE], { confirm: true });
    expect(await program(GONE)).toBeNull();
    expect(
      await prisma.source.count({
        where: {
          id: { in: [gone.sourceId, ...gone.fees.map((f) => f.sourceId)] },
        },
      }),
    ).toBe(0);
    // The history stays, without the program.
    const history = await prisma.daadChange.findFirst({
      where: { daadRef: String(GONE) },
    });
    expect(history?.programId).toBeNull();
  });
});
