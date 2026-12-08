import type { Job } from 'pg-boss';
import { describe, expect, it, vi } from 'vitest';
import type { JobDefinition } from './jobs/types.js';
import { createLogger } from './log.js';
import {
  DEFAULT_QUEUE_SETTINGS,
  registerJobs,
  type BossLike,
} from './queue.js';

type Handler = (batch: Job<object>[]) => Promise<void>;

// A fake pg-boss that only records what the runner asks of it.
function fakeBoss() {
  const handlers = new Map<string, Handler>();
  const boss = {
    createQueue: vi.fn(() => Promise.resolve()),
    updateQueue: vi.fn(() => Promise.resolve()),
    schedule: vi.fn(() => Promise.resolve()),
    work: vi.fn((name: string, _options: object, handler: Handler) => {
      handlers.set(name, handler);
      return Promise.resolve('worker-id');
    }),
  };
  return { boss: boss as unknown as BossLike & typeof boss, handlers };
}

const silent = createLogger(() => undefined);
const job = (id = 'j1') => ({ id, retryCount: 0 }) as Job<object>;

describe('registerJobs', () => {
  it('creates a queue with the retry defaults and starts a worker', async () => {
    const { boss } = fakeBoss();
    const def: JobDefinition = { name: 'a', handler: () => Promise.resolve() };
    await registerJobs(boss, [def], silent);
    expect(boss.createQueue).toHaveBeenCalledWith('a', DEFAULT_QUEUE_SETTINGS);
    expect(boss.updateQueue).toHaveBeenCalledWith('a', DEFAULT_QUEUE_SETTINGS);
    expect(boss.work).toHaveBeenCalledTimes(1);
  });

  it('lets a job override a default', async () => {
    const { boss } = fakeBoss();
    const def: JobDefinition = {
      name: 'a',
      handler: () => Promise.resolve(),
      queue: { retryLimit: 1 },
    };
    await registerJobs(boss, [def], silent);
    expect(boss.createQueue).toHaveBeenCalledWith('a', {
      ...DEFAULT_QUEUE_SETTINGS,
      retryLimit: 1,
    });
  });

  it('schedules only the jobs that have a schedule', async () => {
    const { boss } = fakeBoss();
    const ok = () => Promise.resolve();
    await registerJobs(
      boss,
      [
        { name: 'timed', handler: ok, schedule: '* * * * *' },
        { name: 'manual', handler: ok },
      ],
      silent,
    );
    expect(boss.schedule).toHaveBeenCalledTimes(1);
    expect(boss.schedule).toHaveBeenCalledWith('timed', '* * * * *');
  });

  it('keeps the policy at creation only, and passes work options on', async () => {
    const { boss } = fakeBoss();
    const def: JobDefinition = {
      name: 'a',
      handler: () => Promise.resolve(),
      queue: { policy: 'short' },
      work: { localConcurrency: 5, localGroupConcurrency: 1 },
    };
    await registerJobs(boss, [def], silent);
    expect(boss.createQueue).toHaveBeenCalledWith('a', {
      ...DEFAULT_QUEUE_SETTINGS,
      policy: 'short',
    });
    expect(boss.updateQueue).toHaveBeenCalledWith('a', DEFAULT_QUEUE_SETTINGS);
    expect(boss.work).toHaveBeenCalledWith(
      'a',
      { localConcurrency: 5, localGroupConcurrency: 1 },
      expect.any(Function),
    );
  });

  it('retries with growing pauses by default', () => {
    expect(DEFAULT_QUEUE_SETTINGS.retryBackoff).toBe(true);
    expect(DEFAULT_QUEUE_SETTINGS.retryLimit).toBeGreaterThan(0);
    expect(DEFAULT_QUEUE_SETTINGS.retryDelay).toBeGreaterThan(0);
  });
});

describe('the wrapped handler', () => {
  it('runs the job handler for every job in the batch', async () => {
    const { boss, handlers } = fakeBoss();
    const seen: string[] = [];
    const def: JobDefinition = {
      name: 'a',
      handler: (j) => {
        seen.push(j.id);
        return Promise.resolve();
      },
    };
    await registerJobs(boss, [def], silent);
    await handlers.get('a')!([job('1'), job('2')]);
    expect(seen).toEqual(['1', '2']);
  });

  it('logs a failure and rethrows it so pg-boss retries', async () => {
    const { boss, handlers } = fakeBoss();
    const lines: string[] = [];
    const def: JobDefinition = {
      name: 'a',
      handler: () => Promise.reject(new Error('site down')),
    };
    await registerJobs(
      boss,
      [def],
      createLogger((l) => lines.push(l)),
    );
    await expect(handlers.get('a')!([job()])).rejects.toThrow('site down');
    expect(
      lines.some((l) => l.includes('job failed') && l.includes('site down')),
    ).toBe(true);
  });
});
