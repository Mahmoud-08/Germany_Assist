import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Job } from 'pg-boss';
import { describe, expect, it, vi } from 'vitest';
import { createLogger } from '../log.js';
import {
  API_DIR,
  createDaadSyncDue,
  dueRuns,
  type LastRuns,
} from './daad-sync-due.js';

// GM-63 moved the folders. The job starts `npm run daad:*` in API_DIR; if that folder is wrong the
// job only fails at run time, once an hour, so this test checks the path itself.
describe('API_DIR', () => {
  it('points at the api package (app/api)', () => {
    const pkg = JSON.parse(
      readFileSync(path.join(API_DIR, 'package.json'), 'utf8'),
    ) as { name: string; scripts: Record<string, string> };
    expect(pkg.name).toBe('api');
    expect(pkg.scripts['daad:check']).toBeDefined();
    expect(pkg.scripts['daad:reread']).toBeDefined();
  });
});

const NOW = new Date('2026-12-07T12:00:00Z');
const daysAgo = (days: number) =>
  new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);
const runs = (
  list: Date | null,
  pages: Date | null,
  attempted: Partial<LastRuns['attempted']> = {},
): LastRuns => ({
  accepted: { list, pages },
  attempted: { list, pages, ...attempted },
});

describe('dueRuns', () => {
  it('nothing is due when both ran recently (6 days, 29 days)', () => {
    expect(dueRuns(runs(daysAgo(6), daysAgo(29)), NOW)).toEqual([]);
  });

  it('the list check is due after 7 days', () => {
    expect(dueRuns(runs(daysAgo(8), daysAgo(29)), NOW)).toEqual(['list']);
  });

  it('both are due after 31 days, list first', () => {
    expect(dueRuns(runs(daysAgo(31), daysAgo(31)), NOW)).toEqual([
      'list',
      'pages',
    ]);
  });

  it('a run that never happened is due', () => {
    expect(dueRuns(runs(null, null), NOW)).toEqual(['list', 'pages']);
  });

  it('a refused or failed attempt in the last 24 hours waits (no request every hour)', () => {
    const last = runs(daysAgo(8), daysAgo(1), {
      list: new Date(NOW.getTime() - 3600_000),
    });
    expect(dueRuns(last, NOW)).toEqual([]);
  });

  it('after 24 hours the failed one is tried again', () => {
    const last = runs(daysAgo(8), daysAgo(1), { list: daysAgo(1.5) });
    expect(dueRuns(last, NOW)).toEqual(['list']);
  });
});

describe('daad-sync-due job', () => {
  const lines: string[] = [];
  const log = createLogger((l) => lines.push(l));
  const job = { id: 'j1' } as Job<object>;

  it('runs the due commands in order and nothing else', async () => {
    const runScript = vi.fn().mockResolvedValue(0);
    const def = createDaadSyncDue({
      lastRuns: () => Promise.resolve(runs(null, null)),
      runScript,
      now: () => NOW,
    });
    await def.handler(job, log);
    expect(runScript.mock.calls).toEqual([['daad:check'], ['daad:reread']]);
  });

  it('a refused list check stops there: no re-read, no error (a person reads the report)', async () => {
    const runScript = vi.fn().mockResolvedValue(2);
    const def = createDaadSyncDue({
      lastRuns: () => Promise.resolve(runs(null, null)),
      runScript,
      now: () => NOW,
    });
    await def.handler(job, log);
    expect(runScript).toHaveBeenCalledTimes(1);
    expect(lines.join('\n')).toContain('refused');
  });

  it('a crashed command fails the job so the log shows it', async () => {
    const def = createDaadSyncDue({
      lastRuns: () => Promise.resolve(runs(null, daysAgo(1))),
      runScript: () => Promise.resolve(1),
      now: () => NOW,
    });
    await expect(def.handler(job, log)).rejects.toThrow('exited with 1');
  });

  it('runs hourly, never retried by pg-boss, long enough for a re-read', () => {
    const def = createDaadSyncDue({ lastRuns: vi.fn(), runScript: vi.fn() });
    expect(def.schedule).toBe('17 * * * *');
    expect(def.queue).toMatchObject({ retryLimit: 0, policy: 'stately' });
    expect(def.queue?.expireInSeconds).toBeGreaterThanOrEqual(3600);
  });
});
