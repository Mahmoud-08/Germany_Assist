import { describe, expect, it } from 'vitest';
import type { ExtractClient, ExtractReply } from './client.js';
import { SYSTEM_PROMPT, inputHash } from './prompt.js';
import { checkFacts, extractProgram, type RunDeps } from './run.js';
import type { ChosenPage } from './select-pages.js';
import type { Answer } from './schema.js';
import type { ExtractionToSave, ProgramInput } from './store.js';

const PROGRAM_PAGE =
  'Master Computer Science\nApplicants need IELTS 6.5 or TOEFL iBT 88.\nThe final grade must be 2.5 or better.';
const SPO =
  '§ 1 Zweck\f§ 4 Zugang\nVoraussetzung ist ein Abschluss mit mindestens 180 ECTS-Punkten.';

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
      text: PROGRAM_PAGE,
    },
    {
      pageId: 'page-2',
      versionId: 'ver-2',
      url: 'https://x/spo.pdf',
      level: 1,
      score: 5,
      isPdf: true,
      text: SPO,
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
  english: [
    {
      status: 'yes',
      quote: 'Applicants need IELTS 6.5 or TOEFL iBT 88.',
      pageId: 'P1',
      note: null,
      cefr: null,
      accepted: [
        { test: 'IELTS', overall: 6.5, level: null, sections: [] },
        { test: 'TOEFL iBT', overall: 88, level: null, sections: [] },
      ],
      listIsExhaustive: true,
      moiAccepted: null,
      submitLater: null,
      submitLaterNote: null,
    },
  ],
  grade: [
    {
      status: 'yes',
      quote: 'The final grade must be 2.5 or better.',
      pageId: 'P1',
      note: null,
      asWritten: '2.5 or better',
      worstAllowedGermanGrade: 2.5,
    },
  ],
  ects: [
    {
      status: 'yes',
      quote: 'Voraussetzung ist ein Abschluss mit mindestens 180 ECTS-Punkten.',
      pageId: 'P2',
      note: null,
      minimumEcts: 180,
      usualEcts: null,
    },
  ],
};

const usage = {
  inputTokens: 1000,
  outputTokens: 500,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
};
const answer = (value: unknown, stopReason = 'end_turn'): ExtractReply => ({
  kind: 'answer',
  stopReason,
  model: 'claude-opus-5-5',
  text: typeof value === 'string' ? value : JSON.stringify(value),
  usage,
});

function setup(
  replies: ExtractReply[],
  options: { succeeded?: string[] } = {},
) {
  const saved: ExtractionToSave[] = [];
  let calls = 0;
  const client: ExtractClient = {
    extract: () => {
      const reply = replies[calls++];
      if (!reply) throw new Error('no more replies');
      return Promise.resolve(reply);
    },
  };
  const deps: RunDeps = {
    model: 'claude-opus-5-5',
    client,
    store: {
      programInput: (id) => Promise.resolve(id === 'prog-1' ? input : null),
      hasSucceeded: (_id, hash) =>
        Promise.resolve(options.succeeded?.includes(hash) ?? false),
      saveExtraction: (e) => {
        saved.push(e);
        return Promise.resolve(`ext-${saved.length}`);
      },
    },
  };
  return { deps, saved, calls: () => calls };
}

describe('extractProgram', () => {
  it('stores a valid answer: facts with their page version, PDF page and engine-shaped value', async () => {
    const { deps, saved } = setup([answer(goodAnswer)]);
    const outcome = await extractProgram(deps, 'prog-1');
    expect(outcome).toMatchObject({ kind: 'succeeded', facts: 3, dropped: 0 });
    expect(saved).toHaveLength(1);
    const run = saved[0];
    expect(run).toMatchObject({
      status: 'succeeded',
      attempts: 1,
      error: null,
      pageVersionIds: ['ver-1', 'ver-2'],
    });
    const ects = run.facts.find((f) => f.topic === 'ects');
    expect(ects).toMatchObject({
      pageVersionId: 'ver-2',
      pdfPage: 2,
      value: { kind: 'ects', minimumEcts: 180 },
    });
    const english = run.facts.find((f) => f.topic === 'english');
    expect(english?.value).toEqual({
      accepted: [
        { test: 'IELTS', overall: 6.5 },
        { test: 'TOEFL iBT', overall: 88 },
      ],
      listIsExhaustive: true,
    });
    // 1000 input and 500 output tokens on Opus 5.5: 0.004 + 0.01 dollars.
    expect(run.costUsd).toBeCloseTo(0.014, 6);
  });

  it('asks again once after an invalid answer, and keeps the second if it is valid', async () => {
    const { deps, saved, calls } = setup([
      answer('{"english": [}'),
      answer(goodAnswer),
    ]);
    const outcome = await extractProgram(deps, 'prog-1');
    expect(outcome.kind).toBe('succeeded');
    expect(calls()).toBe(2);
    expect(saved[0]).toMatchObject({
      status: 'succeeded',
      attempts: 2,
      inputTokens: 2000,
    });
  });

  it('DONE-WHEN: two invalid answers are discarded: a failed run with the reason and NO facts', async () => {
    const { deps, saved, calls } = setup([
      answer('not json at all'),
      answer({ ...empty, grade: 'oops' }),
    ]);
    const outcome = await extractProgram(deps, 'prog-1');
    expect(calls()).toBe(2);
    expect(outcome).toMatchObject({ kind: 'failed', facts: 0 });
    expect(saved[0].status).toBe('failed');
    expect(saved[0].facts).toEqual([]);
    expect(saved[0].error).toMatch(/does not fit the schema/);
    // The invalid text itself is not kept anywhere in what is saved.
    expect(JSON.stringify(saved[0])).not.toContain('oops');
  });

  it('treats an answer cut off at the token limit as invalid', async () => {
    const { deps, saved } = setup([
      answer(goodAnswer, 'max_tokens'),
      answer(goodAnswer, 'max_tokens'),
    ]);
    await extractProgram(deps, 'prog-1');
    expect(saved[0]).toMatchObject({
      status: 'failed',
      error: 'answer cut off at the token limit',
      facts: [],
    });
  });

  it('does not ask again after a refusal or a rejected request', async () => {
    const refusal = setup([
      { kind: 'refusal', model: 'claude-opus-5-5', detail: 'cyber: x', usage },
    ]);
    await extractProgram(refusal.deps, 'prog-1');
    expect(refusal.calls()).toBe(1);
    expect(refusal.saved[0]).toMatchObject({
      status: 'failed',
      error: 'the model declined (cyber: x)',
    });

    const rejected = setup([
      { kind: 'bad_request', detail: 'prompt is too long' },
    ]);
    await extractProgram(rejected.deps, 'prog-1');
    expect(rejected.calls()).toBe(1);
    expect(rejected.saved[0]).toMatchObject({
      status: 'failed',
      costUsd: 0,
      facts: [],
    });
  });

  it('drops only the bad facts of a valid answer, counted by reason', async () => {
    const { deps, saved } = setup([
      answer({
        ...goodAnswer,
        gre: [
          // Invented quote: not on the page.
          {
            status: 'no',
            quote: 'The GRE is not required for this program.',
            pageId: 'P1',
            note: null,
            strength: 'required',
          },
        ],
        degree_field: [
          // A field name that is not in our list.
          {
            status: 'yes',
            quote: 'Master Computer Science',
            pageId: 'P1',
            note: null,
            fieldsAsWritten: ['Informatics'],
            acceptedFields: ['Informatics'],
            listIsExhaustive: false,
            boardDecides: false,
          },
        ],
        document: [
          // A page id that was never sent.
          {
            status: 'yes',
            quote: 'Master Computer Science',
            pageId: 'P9',
            note: null,
            kind: 'cv',
            nameAsWritten: 'CV',
            description: 'A curriculum vitae.',
            optional: false,
          },
        ],
      }),
    ]);
    const outcome = await extractProgram(deps, 'prog-1');
    expect(outcome).toMatchObject({ kind: 'succeeded', facts: 3, dropped: 3 });
    expect(saved[0].factsDropped).toEqual({
      quote_not_found: 1,
      value_invalid: 1,
      unknown_page: 1,
    });
  });

  it('rejects a German grade outside 1.0 to 4.0 and a quote too short to be a sentence', async () => {
    const { deps, saved } = setup([
      answer({
        ...empty,
        grade: [
          { ...goodAnswer.grade[0], worstAllowedGermanGrade: 65 },
          { ...goodAnswer.grade[0], quote: '2.5 or better' },
        ],
      }),
    ]);
    await extractProgram(deps, 'prog-1');
    expect(saved[0].facts).toEqual([]);
    expect(saved[0].factsDropped).toEqual({
      value_invalid: 1,
      quote_too_short: 1,
    });
  });

  it('keeps whether a degree list is closed, so an open list is never read as "Not met" later', async () => {
    const fact = {
      status: 'yes' as const,
      quote: 'Applicants need IELTS 6.5 or TOEFL iBT 88.',
      pageId: 'P1',
      note: null,
      fieldsAsWritten: ['computer science', 'data science'],
      acceptedFields: ['Computer Science (core)', 'Data Science'],
      listIsExhaustive: false,
      boardDecides: false,
    };
    const ok = setup([answer({ ...empty, degree_field: [fact] })]);
    await extractProgram(ok.deps, 'prog-1');
    expect(ok.saved[0].facts[0].value).toEqual({
      fieldsAsWritten: ['computer science', 'data science'],
      acceptedFields: ['Computer Science (core)', 'Data Science'],
      listIsExhaustive: false,
      boardDecides: false,
    });

    // An answer that leaves the field out does not fit the schema: asked again, then discarded.
    const { listIsExhaustive: _omit, ...without } = fact;
    void _omit;
    const bad = setup([
      answer({ ...empty, degree_field: [without] }),
      answer({ ...empty, degree_field: [without] }),
    ]);
    await extractProgram(bad.deps, 'prog-1');
    expect(bad.saved[0]).toMatchObject({ status: 'failed', facts: [] });
  });

  it('does not call Claude again for the same input, unless forced', async () => {
    const hash = inputHash(SYSTEM_PROMPT, 'claude-opus-5-5', [
      'ver-1',
      'ver-2',
    ]);
    const same = setup([answer(goodAnswer)], { succeeded: [hash] });
    expect(await extractProgram(same.deps, 'prog-1')).toEqual({
      kind: 'skipped_same_input',
    });
    expect(same.calls()).toBe(0);

    const forced = setup([answer(goodAnswer)], { succeeded: [hash] });
    expect(
      (await extractProgram(forced.deps, 'prog-1', { force: true })).kind,
    ).toBe('succeeded');
  });

  it('a different page version or model is a different input', () => {
    const a = inputHash(SYSTEM_PROMPT, 'claude-opus-5-5', ['ver-1', 'ver-2']);
    expect(
      inputHash(SYSTEM_PROMPT, 'claude-opus-5-5', ['ver-1', 'ver-2']),
    ).toBe(a);
    expect(
      inputHash(SYSTEM_PROMPT, 'claude-opus-5-5', ['ver-1', 'ver-3']),
    ).not.toBe(a);
    expect(
      inputHash(SYSTEM_PROMPT, 'claude-sonnet-5-5', ['ver-1', 'ver-2']),
    ).not.toBe(a);
  });

  it('stores nothing and calls nobody for an unknown program or one without a website', async () => {
    const { deps, saved, calls } = setup([]);
    expect(await extractProgram(deps, 'nope')).toEqual({
      kind: 'program_not_found',
    });
    deps.store.programInput = () =>
      Promise.resolve({ ...input, hasWebsite: false, candidates: [] });
    expect(await extractProgram(deps, 'prog-1')).toEqual({
      kind: 'no_website',
    });
    expect(saved).toEqual([]);
    expect(calls()).toBe(0);
  });
});

describe('checkFacts: one admissions contact per program (GM-67)', () => {
  const text =
    'Questions about the program: Dr. A. Coordinator, a.coord@uni-example.de. General questions: international@uni-example.de';
  const page = {
    id: 'P1',
    versionId: 'v1',
    url: 'https://uni-example.de',
    isPdf: false,
    level: 0,
    text,
  } as unknown as ChosenPage;
  const contact = (quote: string, email: string) => ({
    status: 'yes' as const,
    quote,
    pageId: 'P1',
    note: null,
    email,
    officeAsWritten: null,
  });

  it('keeps the first valid address and counts the others', () => {
    const { facts, dropped } = checkFacts(
      {
        ...empty,
        admissions_contact: [
          contact(
            'Questions about the program: Dr. A. Coordinator, a.coord@uni-example.de',
            'a.coord@uni-example.de',
          ),
          contact(
            'General questions: international@uni-example.de',
            'international@uni-example.de',
          ),
        ],
      },
      [page],
    );
    expect(facts.map((f) => f.value)).toEqual([
      { email: 'a.coord@uni-example.de' },
    ]);
    expect(dropped).toEqual({ extra_contact: 1 });
  });

  it('falls back to the next one when the first is invented', () => {
    const { facts } = checkFacts(
      {
        ...empty,
        admissions_contact: [
          contact(
            'Questions about the program: admission@uni-example.de',
            'admission@uni-example.de',
          ),
          contact(
            'General questions: international@uni-example.de',
            'international@uni-example.de',
          ),
        ],
      },
      [page],
    );
    expect(facts.map((f) => f.value)).toEqual([
      { email: 'international@uni-example.de' },
    ]);
  });
});
