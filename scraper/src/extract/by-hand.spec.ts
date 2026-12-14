import { describe, expect, it } from 'vitest';
import { exportInput, importAnswer } from './by-hand.js';
import type { Answer } from './schema.js';
import type { ExtractionToSave, ProgramInput } from './store.js';

const PAGE =
  'Master Computer Science\nApplicants need IELTS 6.5 or TOEFL iBT 88.\nThe final grade must be 2.5 or better.';
const MODEL = 'by-hand:claude-sonnet-5-5';

const input: ProgramInput = {
  program: {
    id: 'prog-1',
    name: 'Computer Science',
    university: 'Uni X',
    officialUrl: 'https://x/cs',
  },
  hasWebsite: true,
  candidates: [
    {
      pageId: 'page-1',
      versionId: 'ver-1',
      url: 'https://x/cs',
      level: 0,
      score: 0,
      isPdf: false,
      text: PAGE,
    },
  ],
};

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

const goodAnswer: Answer = {
  ...empty,
  grade: [
    {
      status: 'yes',
      quote: 'The final grade must be 2.5 or better.',
      pageId: 'P1',
      note: null,
      asWritten: '2.5 or better',
      worstAllowedGermanGrade: 2.5,
    },
    {
      // Invented: not on the page. Must be dropped, the rest kept.
      status: 'yes',
      quote: 'A grade of 1.5 is required for scholarships.',
      pageId: 'P1',
      note: null,
      asWritten: '1.5',
      worstAllowedGermanGrade: 1.5,
    },
  ],
};

function setup(pages: ProgramInput = input) {
  const saved: ExtractionToSave[] = [];
  const store = {
    programInput: (id: string) =>
      Promise.resolve(id === 'prog-1' ? pages : null),
    saveExtraction: (e: ExtractionToSave) => {
      saved.push(e);
      return Promise.resolve('ext-1');
    },
  };
  return { store, saved };
}

async function exported(store: ReturnType<typeof setup>['store']) {
  const outcome = await exportInput(store, 'prog-1', MODEL);
  if (outcome.kind !== 'ready') throw new Error('export failed');
  return outcome.input;
}

describe('exportInput', () => {
  it('gives the same message and hash an API run would use, plus the page list', async () => {
    const { store } = setup();
    const out = await exported(store);
    expect(out.userMessage).toContain('<page id="P1" url="https://x/cs"');
    expect(out.userMessage).toContain(PAGE);
    expect(out.systemPrompt).toContain('ONE German master');
    expect(out.pages).toEqual([
      {
        id: 'P1',
        url: 'https://x/cs',
        level: 0,
        isPdf: false,
        chars: PAGE.length,
      },
    ]);
    expect(out.inputHash).toMatch(/^[0-9a-f]{64}$/);
    // The model label is part of the hash.
    const other = await exportInput(store, 'prog-1', 'by-hand:other');
    expect(other.kind === 'ready' && other.input.inputHash).not.toBe(
      out.inputHash,
    );
  });

  it('says why there is nothing to export', async () => {
    const { store } = setup();
    expect(await exportInput(store, 'nope', MODEL)).toEqual({
      kind: 'program_not_found',
    });
  });
});

describe('importAnswer', () => {
  const file = (over: Record<string, unknown>, hash: string) => ({
    programId: 'prog-1',
    model: MODEL,
    inputHash: hash,
    answer: goodAnswer,
    ...over,
  });

  it('stores a valid answer with the same checks as an API run: bad facts dropped, the rest kept', async () => {
    const { store, saved } = setup();
    const { inputHash } = await exported(store);
    const outcome = await importAnswer({ store }, file({}, inputHash));
    expect(outcome).toMatchObject({
      kind: 'stored',
      facts: 1,
      dropped: { quote_not_found: 1 },
      byTopic: { grade: 1 },
    });
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      status: 'succeeded',
      model: MODEL,
      inputHash,
      attempts: 1,
      costUsd: 0,
      pageVersionIds: ['ver-1'],
    });
    expect(saved[0].facts[0].value).toEqual({
      asWritten: '2.5 or better',
      worstAllowedGermanGrade: 2.5,
    });
  });

  it('checks without storing in a dry run', async () => {
    const { store, saved } = setup();
    const { inputHash } = await exported(store);
    const outcome = await importAnswer({ store }, file({}, inputHash), {
      dryRun: true,
    });
    expect(outcome).toMatchObject({ kind: 'checked', facts: 1 });
    expect(saved).toEqual([]);
  });

  it('rejects an invalid answer and stores nothing', async () => {
    const { store, saved } = setup();
    const { inputHash } = await exported(store);
    const outcome = await importAnswer(
      { store },
      file({ answer: { ...empty, grade: 'many' } }, inputHash),
    );
    expect(outcome).toMatchObject({ kind: 'rejected' });
    expect(outcome.kind === 'rejected' && outcome.error).toMatch(
      /does not fit the schema/,
    );
    expect(saved).toEqual([]);
  });

  it('rejects an answer made for other pages (hash differs), so P1 can never mean another page', async () => {
    const { store, saved } = setup();
    const { inputHash } = await exported(store);
    // The stored page changed after the export.
    const changed = setup({
      ...input,
      candidates: [{ ...input.candidates[0], versionId: 'ver-2' }],
    });
    const outcome = await importAnswer(
      { store: changed.store },
      file({}, inputHash),
    );
    expect(outcome.kind).toBe('rejected');
    expect(outcome.kind === 'rejected' && outcome.error).toMatch(
      /changed since the export/,
    );
    expect(changed.saved).toEqual([]);
    expect(saved).toEqual([]);
  });

  it('rejects a file that is not an answer file', async () => {
    const { store, saved } = setup();
    const outcome = await importAnswer({ store }, { answer: goodAnswer });
    expect(outcome.kind).toBe('rejected');
    expect(saved).toEqual([]);
  });
});
