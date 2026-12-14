import { describe, expect, it, vi } from 'vitest';
import { runBatch, type Lane } from './batch.js';
import { ApiKeyError, DailyQuotaError, type ExtractClient } from './client.js';
import type { Answer } from './schema.js';
import type { ProgramInput } from './store.js';

// GM-66: the parallel batch run, with fake models and a fake store (no network, no waiting).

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

// Every program has one stored page, so run.ts always reaches the model.
const store = {
  programInput: (id: string): Promise<ProgramInput> =>
    Promise.resolve({
      program: {
        id,
        name: id,
        university: 'Uni',
        officialUrl: `https://x/${id}`,
      },
      hasWebsite: true,
      candidates: [
        {
          pageId: `p-${id}`,
          versionId: `v-${id}`,
          url: `https://x/${id}`,
          level: 0,
          score: 0,
          isPdf: false,
          text: 'Page text.',
        },
      ],
    }),
  hasSucceeded: () => Promise.resolve(false),
  saveExtraction: vi.fn(() => Promise.resolve('extraction-id')),
};

const answers: ExtractClient = {
  extract: ({ model }) =>
    Promise.resolve({
      kind: 'answer',
      stopReason: 'end_turn',
      model,
      text: JSON.stringify(empty),
      usage: {
        inputTokens: 10,
        outputTokens: 5,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
      },
    }),
};

// A model that answers `quota` times, then reports its daily quota used up.
function withQuota(quota: number): ExtractClient {
  let used = 0;
  return {
    extract: (request) =>
      used++ < quota
        ? answers.extract(request)
        : Promise.reject(new DailyQuotaError('429 per day')),
  };
}

// A 1 ms timer for every wait: fast, but it lets the other lanes' timers run (an instantly
// resolved promise would starve them; that was a real bug, fixed with idleWait).
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 1));
const run = (lanes: Lane[], ids: string[]) =>
  runBatch({ store, lanes, sleep: tick, idleWait: tick, busyPauseMs: 0 }, ids);
const ids = (n: number) => Array.from({ length: n }, (_, i) => `prog-${i + 1}`);
const byModel = (results: Awaited<ReturnType<typeof run>>['results']) =>
  results.reduce<Record<string, number>>(
    (acc, r) => ({ ...acc, [r.model]: (acc[r.model] ?? 0) + 1 }),
    {},
  );

describe('runBatch', () => {
  it('reads every program once, sharing them between the lanes', async () => {
    const summary = await run(
      [
        { model: 'gemini-a', client: answers },
        { model: 'gemini-b', client: answers },
      ],
      ids(6),
    );
    expect(summary.results).toHaveLength(6);
    expect(new Set(summary.results.map((r) => r.programId)).size).toBe(6);
    expect(summary.left).toEqual([]);
    // Both lanes worked.
    expect(Object.keys(byModel(summary.results)).sort()).toEqual([
      'gemini-a',
      'gemini-b',
    ]);
  });

  it('a lane out of daily quota hands its program to another lane', async () => {
    const summary = await run(
      [
        { model: 'gemini-small', client: withQuota(1) },
        { model: 'gemini-big', client: withQuota(100) },
      ],
      ids(5),
    );
    expect(summary.results).toHaveLength(5);
    expect(summary.left).toEqual([]);
    expect(summary.outOfQuota).toEqual(['gemini-small']);
    expect(byModel(summary.results)['gemini-small']).toBe(1);
  });

  it('when every lane is out of quota, the rest is left for the next run', async () => {
    const summary = await run(
      [
        { model: 'gemini-a', client: withQuota(2) },
        { model: 'gemini-b', client: withQuota(1) },
      ],
      ids(6),
    );
    expect(summary.results).toHaveLength(3);
    expect(summary.left).toHaveLength(3);
    expect(summary.outOfQuota.sort()).toEqual(['gemini-a', 'gemini-b']);
    // Nothing read twice, nothing lost.
    const read = summary.results.map((r) => r.programId);
    expect(new Set([...read, ...summary.left]).size).toBe(6);
  });

  it('a busy model hands the program on; another lane reads it', async () => {
    const busy: ExtractClient = {
      extract: () => Promise.reject(new Error('Gemini API 503 UNAVAILABLE')),
    };
    const summary = await run(
      [
        { model: 'gemini-busy', client: busy },
        { model: 'gemini-ok', client: answers },
      ],
      ids(3),
    );
    const ok = summary.results.filter((r) => 'outcome' in r);
    expect(ok).toHaveLength(3);
    expect(ok.every((r) => r.model === 'gemini-ok')).toBe(true);
  });

  it('a program that fails 3 times is given up for this run, with the error', async () => {
    const broken: ExtractClient = {
      extract: () =>
        Promise.reject(new Error('Gemini API 403 PERMISSION_DENIED')),
    };
    const summary = await run([{ model: 'gemini-a', client: broken }], ids(1));
    expect(summary.results).toHaveLength(1);
    const [result] = summary.results;
    expect(result.programId).toBe('prog-1');
    expect('error' in result && result.error).toContain('403');
    expect(summary.left).toEqual([]);
  });

  it('a refused key stops every lane at once: nothing read, nothing stored, all left', async () => {
    const refused: ExtractClient = {
      extract: () => Promise.reject(new ApiKeyError('400 API key not valid')),
    };
    store.saveExtraction.mockClear();
    const summary = await run(
      [
        { model: 'gemini-a', client: refused },
        { model: 'gemini-b', client: refused },
      ],
      ids(5),
    );
    expect(summary.stopped).toContain('API key');
    expect(summary.results).toEqual([]);
    expect(summary.left).toHaveLength(5);
    expect(store.saveExtraction).not.toHaveBeenCalled();
  });

  it('lanes really run at the same time', async () => {
    let active = 0;
    let most = 0;
    const slow: ExtractClient = {
      extract: async (request) => {
        active++;
        most = Math.max(most, active);
        await new Promise((r) => setTimeout(r, 5));
        active--;
        return answers.extract(request);
      },
    };
    await run(
      [
        { model: 'gemini-a', client: slow },
        { model: 'gemini-b', client: slow },
        { model: 'gemini-c', client: slow },
      ],
      ids(6),
    );
    expect(most).toBe(3);
  });
});

describe('runBatch with two keys (GM-68)', () => {
  it('a refused Groq key stops only the Groq lane; Gemini reads everything', async () => {
    const refused: ExtractClient = {
      extract: () => Promise.reject(new ApiKeyError('Groq 401')),
    };
    const summary = await run(
      [
        {
          model: 'groq/openai/gpt-oss-120b',
          client: refused,
          keyGroup: 'groq',
        },
        { model: 'gemini-3.8-flash', client: answers, keyGroup: 'gemini' },
      ],
      ids(4),
    );
    expect(summary.stopped).toMatch(/Groq 401/);
    expect(summary.left).toEqual([]);
    expect(summary.results).toHaveLength(4);
    expect(new Set(summary.results.map((r) => r.model))).toEqual(
      new Set(['gemini-3.8-flash']),
    );
  });
});
