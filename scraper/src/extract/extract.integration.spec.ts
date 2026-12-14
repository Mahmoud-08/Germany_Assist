// Runs against the real Docker database (local only), with a FAKE Claude: no network, no cost.
// A small program is built in the real tables: its website (stored with a #fragment in the DAAD
// address, like many real ones), an admission page and a regulation PDF one link down, a page two
// links down, a scanned PDF without text, and a page of the same site that nothing links to.
import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import type { PgBoss } from 'pg-boss';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createExtractProgram } from '../jobs/extract-program.js';
import { createLogger } from '../log.js';
import { PAGE_BREAK } from '../pages/pdf.js';
import { createBoss, registerJobs } from '../queue.js';
import type { ExtractClient, ExtractReply } from './client.js';
import { exportInput, importAnswer } from './by-hand.js';
import { enqueueExtraction } from './enqueue.js';
import { PROMPT_VERSION } from './prompt.js';
import { extractProgram } from './run.js';
import type { Answer } from './schema.js';
import { createExtractStore } from './store.js';

const dbUrl = process.env.DATABASE_URL!;
const tag = randomBytes(4).toString('hex');
const host = `extract-test-${tag}.example`;
const schema = `pgboss_test_${tag}_extract`;
const url = (path: string) => `https://${host}${path}`;

const ROOT_TEXT =
  'Master in Data Engineering\nApplicants need IELTS 6.5 or an equivalent certificate.\nThe programme takes four semesters.';
const ADMISSION_TEXT =
  'Admission\nInternational applicants apply via uni-assist.\nPlease upload a CV and a motivation letter.';
const SPO_TEXT = `§ 1 Geltungsbereich${PAGE_BREAK}§ 3 Qualifikation\nVoraussetzung ist ein Hochschulabschluss mit mindestens 180 ECTS-Punk-\nten in Informatik.`;
const DEEP_TEXT =
  'Contact the examination office for questions about the regulations.';
const UNLINKED_TEXT = 'Bachelor in Something Else: SECRET-UNLINKED-PAGE.';

const empty: Answer = {
  english: [],
  german: [],
  grade: [],
  gre: [],
  degree_field: [],
  ects: [],
  application_route: [],
  document: [],
  admissions_contact: [],
};

// P-ids follow the order of select-pages.ts: website, then link score, then depth.
// Scores below: SPO 9, admission 5, deep 2. So P1 website, P2 SPO, P3 admission, P4 deep.
const answer: Answer = {
  ...empty,
  english: [
    {
      status: 'yes',
      quote: 'Applicants need IELTS 6.5 or an equivalent certificate.',
      pageId: 'P1',
      note: null,
      cefr: null,
      accepted: [{ test: 'IELTS', overall: 6.5, level: null, sections: [] }],
      listIsExhaustive: false,
      moiAccepted: null,
      submitLater: null,
      submitLaterNote: null,
    },
  ],
  ects: [
    {
      status: 'yes',
      // Joined across the PDF line-end hyphen ("ECTS-Punk-" / "ten").
      quote:
        'Voraussetzung ist ein Hochschulabschluss mit mindestens 180 ECTS-Punkten in Informatik.',
      pageId: 'P2',
      note: 'SPO § 3',
      minimumEcts: 180,
      usualEcts: null,
    },
  ],
  gre: [
    {
      // Invented: this sentence is on no page. Must be dropped.
      status: 'no',
      quote: 'The GRE is not required for this programme.',
      pageId: 'P1',
      note: null,
      strength: 'required',
    },
  ],
  application_route: [
    {
      status: 'yes',
      quote: 'International applicants apply via uni-assist.',
      pageId: 'P3',
      note: null,
      route: 'uni_assist',
      vpd: 'unknown',
    },
  ],
};

const usage = {
  inputTokens: 2000,
  outputTokens: 800,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
};

// A fake Claude that answers from a list and remembers what it was sent.
function fakeClient(replies: (Answer | string)[]) {
  const sent: string[] = [];
  const client: ExtractClient = {
    extract: (request) => {
      sent.push(request.user);
      const next = replies[sent.length - 1];
      if (next === undefined)
        return Promise.reject(new Error('fake Claude: no reply left'));
      const reply: ExtractReply = {
        kind: 'answer',
        stopReason: 'end_turn',
        model: request.model,
        text: typeof next === 'string' ? next : JSON.stringify(next),
        usage,
      };
      return Promise.resolve(reply);
    },
  };
  return { client, sent };
}

describe('extraction on the real database (fake Claude)', () => {
  const pool = new pg.Pool({ connectionString: dbUrl });
  const store = createExtractStore(pool);
  const ids = {
    university: randomUUID(),
    source: randomUUID(),
    program: randomUUID(),
  };
  const pages: Record<string, { id: string; version: string }> = {};
  let boss: PgBoss;

  async function addPage(
    name: string,
    path: string,
    depth: number,
    text: string,
    pdf = false,
  ) {
    const id = randomUUID();
    const version = randomUUID();
    await pool.query(
      `insert into page (id, url, host, status, depth) values ($1, $2, $3, 'fetched', $4)`,
      [id, url(path), host, depth],
    );
    await pool.query(
      `insert into page_version (id, page_id, content_hash, text, content_type, http_status, raw_gzip, fetched_at, last_seen_at)
       values ($1, $2, $3, $4, $5, 200, '\\x00'::bytea, now(), now())`,
      [
        version,
        id,
        `hash-${name}`,
        text,
        pdf ? 'application/pdf' : 'text/html',
      ],
    );
    pages[name] = { id, version };
  }

  async function link(from: string, to: string, score: number) {
    await pool.query(
      `insert into page_link (id, from_page_id, to_page_id, label, score) values ($1, $2, $3, 'x', $4)`,
      [randomUUID(), pages[from].id, pages[to].id, score],
    );
  }

  const factsOf = async (extractionId: string) =>
    (
      await pool.query<{
        topic: string;
        quote: string;
        page_version_id: string;
        pdf_page: number | null;
        value: unknown;
      }>(
        'select topic::text, quote, page_version_id, pdf_page, value from extracted_fact where extraction_id = $1 order by topic',
        [extractionId],
      )
    ).rows;

  beforeAll(async () => {
    await pool.query(`insert into university (id, name) values ($1, $2)`, [
      ids.university,
      `Test University ${tag}`,
    ]);
    await pool.query(
      `insert into source (id, url, quote, fetched_at, content_hash) values ($1, 'https://daad.example', 'q', now(), 'test')`,
      [ids.source],
    );
    // The DAAD address has a #fragment; the page row does not (pages/store.ts drops it).
    await pool.query(
      `insert into program (id, university_id, source_id, name, degree_type, official_url)
       values ($1, $2, $3, 'Data Engineering', 'Master', $4)`,
      [ids.program, ids.university, ids.source, url('/prog#overview')],
    );
    await addPage('root', '/prog', 0, ROOT_TEXT);
    await addPage('admission', '/admission', 1, ADMISSION_TEXT);
    await addPage('spo', '/spo.pdf', 1, SPO_TEXT, true);
    await addPage('scan', '/scan.pdf', 1, '', true);
    await addPage('deep', '/deep', 2, DEEP_TEXT);
    await addPage('unlinked', '/bachelor', 1, UNLINKED_TEXT);
    await link('root', 'admission', 5);
    await link('root', 'spo', 9);
    await link('root', 'scan', 9);
    await link('admission', 'deep', 2);

    boss = createBoss(dbUrl, schema);
    boss.on('error', () => undefined);
    await boss.start();
  });

  afterAll(async () => {
    await boss.stop({ graceful: true });
    // The program's extractions and facts go with it (on delete cascade), the versions with the pages.
    await pool.query('delete from program where id = $1', [ids.program]);
    await pool.query('delete from source where id = $1', [ids.source]);
    await pool.query('delete from university where id = $1', [ids.university]);
    await pool.query('delete from page where host = $1', [host]);
    await pool.query(`drop schema if exists ${schema} cascade`);
    await pool.end();
  });

  it('sends the linked pages, stores the facts whose quotes are found, drops the invented one', async () => {
    const fake = fakeClient([answer]);
    const outcome = await extractProgram(
      { store, client: fake.client, model: 'claude-opus-5-5' },
      ids.program,
    );
    expect(outcome).toMatchObject({ kind: 'succeeded', facts: 3, dropped: 1 });

    // What Claude saw: the four linked pages with text, in order; not the scan, not the unlinked page.
    expect(fake.sent).toHaveLength(1);
    expect(fake.sent[0]).toContain(ROOT_TEXT);
    expect(fake.sent[0]).toContain(
      '<page id="P2" url="' + url('/spo.pdf') + '" kind="pdf"',
    );
    expect(fake.sent[0]).not.toContain('SECRET-UNLINKED-PAGE');

    const { rows } = await pool.query<{
      status: string;
      page_version_ids: string[];
      pages_skipped: unknown;
      facts_dropped: unknown;
      attempts: number;
      cost_usd: string;
    }>(
      'select status::text, page_version_ids, pages_skipped, facts_dropped, attempts, cost_usd from extraction where program_id = $1',
      [ids.program],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      status: 'succeeded',
      attempts: 1,
      facts_dropped: { quote_not_found: 1 },
      page_version_ids: [
        pages.root.version,
        pages.spo.version,
        pages.admission.version,
        pages.deep.version,
      ],
    });
    expect(rows[0].pages_skipped).toEqual([
      {
        pageId: pages.scan.id,
        url: url('/scan.pdf'),
        chars: 0,
        reason: 'no_text',
      },
    ]);
    // 2000 in, 800 out on Opus 5.5: 0.008 + 0.016 dollars.
    expect(Number(rows[0].cost_usd)).toBeCloseTo(0.024, 4);

    const facts = await factsOf(
      outcome.kind === 'succeeded' ? outcome.extractionId : '',
    );
    expect(facts.map((f) => f.topic)).toEqual([
      'application_route',
      'ects',
      'english',
    ]);
    const ects = facts.find((f) => f.topic === 'ects');
    expect(ects).toMatchObject({
      page_version_id: pages.spo.version,
      pdf_page: 2,
      value: { kind: 'ects', minimumEcts: 180 },
    });
  });

  it('does not ask Claude again when nothing changed', async () => {
    const fake = fakeClient([]);
    const outcome = await extractProgram(
      { store, client: fake.client, model: 'claude-opus-5-5' },
      ids.program,
    );
    expect(outcome).toEqual({ kind: 'skipped_same_input' });
    expect(fake.sent).toHaveLength(0);
  });

  // GM-66: the batch run's "already done" list counts a succeeded run with this prompt version,
  // whichever model wrote it (the run above was by a Claude model name).
  it('doneProgramIds finds the program for this prompt version, by any model', async () => {
    expect((await store.doneProgramIds(PROMPT_VERSION)).has(ids.program)).toBe(
      true,
    );
    expect(
      (await store.doneProgramIds(PROMPT_VERSION + 1)).has(ids.program),
    ).toBe(false);
  });

  it('DONE-WHEN: invalid output is asked again once, then discarded: a failed run and no facts stored', async () => {
    // Another model is another input, so this is a new run next to the first.
    const fake = fakeClient([
      '{"english": [',
      JSON.stringify({ ...empty, ects: 'many' }),
    ]);
    const outcome = await extractProgram(
      { store, client: fake.client, model: 'claude-sonnet-5-5' },
      ids.program,
    );
    expect(fake.sent).toHaveLength(2);
    expect(outcome.kind).toBe('failed');

    const { rows } = await pool.query<{
      id: string;
      status: string;
      error: string;
      attempts: number;
    }>(
      `select id, status::text, error, attempts from extraction where program_id = $1 and model = 'claude-sonnet-5-5'`,
      [ids.program],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: 'failed', attempts: 2 });
    expect(rows[0].error).toMatch(/does not fit the schema/);
    expect(await factsOf(rows[0].id)).toEqual([]);
    // The facts of the earlier, valid run are untouched.
    const all = await pool.query<{ n: number }>(
      'select count(*)::int as n from extracted_fact where program_id = $1',
      [ids.program],
    );
    expect(all.rows[0].n).toBe(3);
  });

  it('runs as a queue job in the worker', async () => {
    const fake = fakeClient([answer]);
    const job = createExtractProgram({
      store,
      client: fake.client,
      model: 'claude-test-model',
    });
    await registerJobs(
      boss,
      [job],
      createLogger(() => undefined),
    );
    expect(await enqueueExtraction(boss, { programId: ids.program })).toBe(
      true,
    );

    const deadline = Date.now() + 30_000;
    let status: string | undefined;
    while (Date.now() < deadline && !status) {
      const { rows } = await pool.query<{ status: string }>(
        `select status::text from extraction where program_id = $1 and model = 'claude-test-model'`,
        [ids.program],
      );
      status = rows[0]?.status;
      if (!status) await new Promise((resolve) => setTimeout(resolve, 250));
    }
    expect(status).toBe('succeeded');
    expect(fake.sent).toHaveLength(1);
  });

  it('by hand: export the pages, import an answer file with the same checks, no API', async () => {
    const label = 'by-hand:test';
    const out = await exportInput(store, ids.program, label);
    if (out.kind !== 'ready') throw new Error('export failed');
    // The exported message is what an API run would send: same pages, same ids.
    expect(out.input.pages.map((p) => p.id)).toEqual(['P1', 'P2', 'P3', 'P4']);
    expect(out.input.userMessage).toContain(ROOT_TEXT);
    expect(out.input.userMessage).not.toContain('SECRET-UNLINKED-PAGE');

    const file = {
      programId: ids.program,
      model: label,
      inputHash: out.input.inputHash,
      answer,
    };
    // A dry run checks and stores nothing.
    const dry = await importAnswer({ store }, file, { dryRun: true });
    expect(dry).toMatchObject({
      kind: 'checked',
      facts: 3,
      dropped: { quote_not_found: 1 },
    });
    const before = await pool.query<{ n: number }>(
      'select count(*)::int as n from extraction where program_id = $1 and model = $2',
      [ids.program, label],
    );
    expect(before.rows[0].n).toBe(0);

    const stored = await importAnswer({ store }, file);
    expect(stored).toMatchObject({ kind: 'stored', facts: 3 });
    const { rows } = await pool.query<{
      status: string;
      cost_usd: string;
      attempts: number;
    }>(
      'select status::text, cost_usd, attempts from extraction where program_id = $1 and model = $2',
      [ids.program, label],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: 'succeeded', attempts: 1 });
    expect(Number(rows[0].cost_usd)).toBe(0);
    const facts = await factsOf(
      stored.kind === 'stored' ? stored.extractionId! : '',
    );
    expect(facts.map((f) => f.topic)).toEqual([
      'application_route',
      'ects',
      'english',
    ]);

    // An invalid answer, or an answer for other pages, stores nothing.
    const bad = await importAnswer(
      { store },
      { ...file, answer: { ...empty, grade: 'many' } },
    );
    expect(bad.kind).toBe('rejected');
    const stale = await importAnswer(
      { store },
      { ...file, inputHash: 'not-the-hash' },
    );
    expect(stale.kind).toBe('rejected');
    const after = await pool.query<{ n: number }>(
      'select count(*)::int as n from extracted_fact where extraction_id = $1',
      [stored.kind === 'stored' ? stored.extractionId : ''],
    );
    expect(after.rows[0].n).toBe(3);
  });
});
