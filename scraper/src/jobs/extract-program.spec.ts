import type { Job } from 'pg-boss';
import { describe, expect, it, vi } from 'vitest';
import { DailyQuotaError, type ExtractClient } from '../extract/client.js';
import type { ExtractStore, ProgramInput } from '../extract/store.js';
import { createLogger } from '../log.js';
import {
  createExtractProgram,
  secondsUntilQuotaReset,
} from './extract-program.js';

// GM-66: what the job does when the free tier's daily quota is used up.

describe('secondsUntilQuotaReset (midnight Pacific time, plus 5 minutes)', () => {
  it('counts to the next midnight in Los Angeles', () => {
    // 2026-12-10 20:00 UTC is 12:00 noon in Los Angeles (PST, UTC-8): 12 h + 5 min to go.
    expect(secondsUntilQuotaReset(new Date('2026-12-10T20:00:00Z'))).toBe(
      12 * 3600 + 5 * 60,
    );
  });

  it('just before midnight there it is only the 5 minutes left over', () => {
    // 07:59:00 UTC = 23:59:00 in Los Angeles.
    expect(secondsUntilQuotaReset(new Date('2026-12-11T07:59:00Z'))).toBe(
      60 + 5 * 60,
    );
  });
});

describe('extract-program job', () => {
  const lines: string[] = [];
  const log = createLogger((l) => lines.push(l));
  const job = { id: 'j1', data: { programId: 'prog-1' } } as Job<object>;

  // One program with one stored page: enough for the job to reach the model.
  const input: ProgramInput = {
    program: {
      id: 'prog-1',
      name: 'CS',
      university: 'Uni X',
      officialUrl: 'https://x/cs',
    },
    hasWebsite: true,
    candidates: [
      {
        pageId: 'p1',
        versionId: 'v1',
        url: 'https://x/cs',
        level: 0,
        score: 0,
        isPdf: false,
        text: 'Applicants need IELTS 6.5.',
      },
    ],
  };
  const saveExtraction = vi.fn();
  const store = {
    programInput: () => Promise.resolve(input),
    hasSucceeded: () => Promise.resolve(false),
    saveExtraction,
  } as unknown as ExtractStore;
  const quotaGone: ExtractClient = {
    extract: () =>
      Promise.reject(new DailyQuotaError('429 RESOURCE_EXHAUSTED')),
  };

  it('daily quota used up: queues the program for after the reset and stores nothing', async () => {
    const requeue = vi.fn().mockResolvedValue(undefined);
    const def = createExtractProgram({
      store,
      client: quotaGone,
      model: 'gemini-4-hydrogen',
      requeue,
      now: () => new Date('2026-12-10T20:00:00Z'),
    });
    await def.handler(job, log);
    expect(requeue).toHaveBeenCalledWith(
      { programId: 'prog-1' },
      12 * 3600 + 5 * 60,
    );
    expect(saveExtraction).not.toHaveBeenCalled();
  });

  it('any other error still fails the attempt, so pg-boss retries it', async () => {
    const requeue = vi.fn();
    const def = createExtractProgram({
      store,
      client: {
        extract: () => Promise.reject(new Error('Gemini API 503 UNAVAILABLE')),
      },
      model: 'gemini-4-hydrogen',
      requeue,
    });
    await expect(def.handler(job, log)).rejects.toThrow('503');
    expect(requeue).not.toHaveBeenCalled();
  });
});
