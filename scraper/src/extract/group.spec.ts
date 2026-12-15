import { describe, expect, it } from 'vitest';
import type { ExtractClient, ExtractReply } from './client.js';
import {
  buildGroup,
  buildGroupMessage,
  extractGroup,
  GROUP_SYSTEM_PROMPT,
  packGroups,
  type ReadyProgram,
} from './group.js';
import { inputHash } from './prompt.js';
import type { Answer } from './schema.js';
import type { ChosenPage } from './select-pages.js';
import type { ExtractionToSave } from './store.js';

const page = (versionId: string, text: string): ChosenPage => ({
  id: 'P?',
  pageId: `page-${versionId}`,
  versionId,
  url: `https://x/${versionId}`,
  level: 0,
  score: 0,
  isPdf: false,
  text,
});

function program(
  id: string,
  university: string,
  pages: ChosenPage[],
): ReadyProgram {
  return {
    programId: id,
    program: { id, name: `Program ${id}`, university, officialUrl: null },
    selection: {
      pages,
      skipped: [],
      chars: pages.reduce((a, p) => a + p.text.length, 0),
    },
  };
}

const SHARED = page('shared', 'All master programs need IELTS 6.5.');
const OWN_A = page('a', 'Program A needs a CV.');
const OWN_B = page('b', 'Program B needs a motivation letter.');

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

const english = (pageId: string) => ({
  status: 'yes' as const,
  quote: 'All master programs need IELTS 6.5.',
  pageId,
  note: null,
  cefr: null,
  accepted: [{ test: 'IELTS', overall: 6.5, level: null, sections: [] }],
  listIsExhaustive: false,
  moiAccepted: null,
  submitLater: null,
  submitLaterNote: null,
});

const cv = (pageId: string) => ({
  kind: 'cv' as const,
  status: 'yes' as const,
  quote: 'Program A needs a CV.',
  pageId,
  note: null,
  nameAsWritten: 'CV',
  description: 'A CV.',
  optional: false,
});

const usage = {
  inputTokens: 1000,
  outputTokens: 400,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
};
const reply = (value: unknown): ExtractReply => ({
  kind: 'answer',
  stopReason: 'end_turn',
  model: 'gemini-3.8-flash',
  text: typeof value === 'string' ? value : JSON.stringify(value),
  usage,
});

function setup(replies: ExtractReply[]) {
  const saved: ExtractionToSave[] = [];
  const requests: Parameters<ExtractClient['extract']>[0][] = [];
  let calls = 0;
  const client: ExtractClient = {
    extract: (request) => {
      requests.push(request);
      const next = replies[calls++];
      if (!next) throw new Error('no more replies');
      return Promise.resolve(next);
    },
  };
  const store = {
    saveExtraction: (run: ExtractionToSave) => {
      saved.push(run);
      return Promise.resolve(`run-${saved.length}`);
    },
  } as unknown as Parameters<typeof extractGroup>[0]['store'];
  return {
    deps: { store, client, model: 'gemini-3.8-flash' },
    saved,
    requests,
  };
}

describe('packGroups', () => {
  it('sends a page shared by programs of one university once', () => {
    const [group] = packGroups([
      program('a', 'Uni X', [SHARED, OWN_A]),
      program('b', 'Uni X', [SHARED, OWN_B]),
    ]);
    expect(group.pages.map((p) => p.versionId)).toEqual(['shared', 'a', 'b']);
    expect(group.pages.map((p) => p.id)).toEqual(['P1', 'P2', 'P3']);
    expect(group.pagesOf.get('a')!.map((p) => p.id)).toEqual(['P1', 'P2']);
    expect(group.pagesOf.get('b')!.map((p) => p.id)).toEqual(['P1', 'P3']);
    expect(group.chars).toBe(
      SHARED.text.length + OWN_A.text.length + OWN_B.text.length,
    );
  });

  it('starts a new group when the shared text would pass the limit', () => {
    const big = (id: string) =>
      program(id, `Uni ${id}`, [page(id, 'x'.repeat(400))]);
    const groups = packGroups([big('1'), big('2'), big('3')], 900);
    expect(groups.map((g) => g.programs.map((p) => p.programId))).toEqual([
      ['1', '2'],
      ['3'],
    ]);
  });

  it('counts a shared page once against the limit', () => {
    const shared = page('s', 'x'.repeat(800));
    const groups = packGroups(
      [program('a', 'Uni', [shared]), program('b', 'Uni', [shared])],
      900,
    );
    expect(groups).toHaveLength(1);
  });

  it('keeps at most the given number of programs per group', () => {
    const small = (id: string) => program(id, 'Uni', [page(id, 'x')]);
    const groups = packGroups(
      ['1', '2', '3', '4', '5'].map(small),
      1_000_000,
      2,
    );
    expect(groups.map((g) => g.programs.length)).toEqual([2, 2, 1]);
  });

  it('puts a program bigger than the limit in a group of its own', () => {
    const groups = packGroups(
      [
        program('a', 'Uni', [page('a', 'x'.repeat(50))]),
        program('b', 'Uni', [page('b', 'x'.repeat(2000))]),
      ],
      100,
    );
    expect(groups.map((g) => g.programs.map((p) => p.programId))).toEqual([
      ['a'],
      ['b'],
    ]);
  });
});

describe('buildGroupMessage', () => {
  it('names each program with its letter and its own pages', () => {
    const group = buildGroup([
      program('a', 'Uni X', [SHARED, OWN_A]),
      program('b', 'Uni X', [SHARED, OWN_B]),
    ]);
    const message = buildGroupMessage(group);
    expect(message).toContain('PROGRAM A: Program a | UNIVERSITY: Uni X');
    expect(message).toContain('ITS PAGES: P1, P2');
    expect(message).toContain('ITS PAGES: P1, P3');
    // The shared page is in the message once.
    expect(message.split('All master programs need IELTS 6.5.')).toHaveLength(
      2,
    );
  });
});

describe('extractGroup', () => {
  const group = () =>
    buildGroup([
      program('a', 'Uni X', [SHARED, OWN_A]),
      program('b', 'Uni X', [SHARED, OWN_B]),
    ]);

  it('stores one run per program, each with its own facts', async () => {
    const { deps, saved, requests } = setup([
      reply({
        programs: [
          {
            ...empty,
            program: 'A',
            english: [english('P1')],
            document: [cv('P2')],
          },
          { ...empty, program: 'B', english: [english('P1')] },
        ],
      }),
    ]);
    const results = await extractGroup(deps, group());

    expect(requests).toHaveLength(1);
    expect(requests[0].system).toBe(GROUP_SYSTEM_PROMPT);
    expect(results.map((r) => [r.programId, r.outcome.kind])).toEqual([
      ['a', 'succeeded'],
      ['b', 'succeeded'],
    ]);
    expect(saved.map((s) => [s.programId, s.facts.length])).toEqual([
      ['a', 2],
      ['b', 1],
    ]);
    expect(saved[0].pageVersionIds).toEqual(['shared', 'a']);
    expect(saved[1].pageVersionIds).toEqual(['shared', 'b']);
    expect(saved[0].inputHash).toBe(
      inputHash(GROUP_SYSTEM_PROMPT, 'gemini-3.8-flash', ['shared', 'a']),
    );
    // The tokens are split by each program's share of the text, not counted twice.
    const total = saved.reduce((a, s) => a + s.inputTokens, 0);
    expect(Math.abs(total - usage.inputTokens)).toBeLessThanOrEqual(1);
  });

  it("drops a fact that cites another program's page", async () => {
    // P2 is A's page; B citing it is moving a fact between programs.
    const { deps, saved } = setup([
      reply({
        programs: [
          { ...empty, program: 'A' },
          { ...empty, program: 'B', document: [cv('P2')] },
        ],
      }),
    ]);
    await extractGroup(deps, group());
    expect(saved[1].facts).toHaveLength(0);
    expect(Object.values(saved[1].factsDropped)).toEqual([1]);
  });

  it('stores a program missing from the answer as failed', async () => {
    const { deps, saved } = setup([
      reply({
        programs: [{ ...empty, program: 'A', english: [english('P1')] }],
      }),
    ]);
    const results = await extractGroup(deps, group());
    expect(saved.map((s) => s.status)).toEqual(['succeeded', 'failed']);
    expect(results[1].outcome).toMatchObject({
      kind: 'failed',
      error: 'program B is missing from the answer',
    });
  });

  it('asks again once when the answer is not the group shape', async () => {
    const { deps, saved, requests } = setup([
      reply({ english: [] }),
      reply({
        programs: [
          { ...empty, program: 'a' },
          { ...empty, program: 'B' },
        ],
      }),
    ]);
    await extractGroup(deps, group());
    expect(requests).toHaveLength(2);
    expect(saved.map((s) => [s.status, s.attempts])).toEqual([
      ['succeeded', 2],
      ['succeeded', 2],
    ]);
  });

  it('stores every program as failed when no answer fits', async () => {
    const { deps, saved } = setup([reply('nope'), reply('still nope')]);
    await extractGroup(deps, group());
    expect(saved.map((s) => [s.status, s.error])).toEqual([
      ['failed', 'answer is not valid JSON'],
      ['failed', 'answer is not valid JSON'],
    ]);
  });
});
