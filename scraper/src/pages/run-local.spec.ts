import { describe, expect, it } from 'vitest';
import type { JobDefinition } from '../jobs/types.js';
import { createLogger } from '../log.js';
import { createLocalRunner } from './run-local.js';
import type { PageRow } from './store.js';

const page = (url: string): PageRow => ({
  id: url,
  url,
  host: 'x',
  status: 'queued',
  failure: null,
  attempts: 0,
  depth: 0,
});
const log = createLogger(() => {});

describe('createLocalRunner', () => {
  it('runs every page once, also the links the job adds on the way', async () => {
    const runner = createLocalRunner();
    const seen: string[] = [];
    const job = {
      name: 'fetch-page',
      handler: async (j: { data: { url: string } }) => {
        seen.push(j.data.url);
        if (j.data.url === 'a') await runner.add(page('b'));
        await runner.add(page('a')); // a page already in the run is not added twice
      },
    } as unknown as JobDefinition;
    await runner.add(page('a'));
    const result = await runner.run(job, log);
    expect(seen).toEqual(['a', 'b']);
    expect(result).toEqual({ handled: 2, leftForLater: 0 });
  });

  it('sits out a short retry and leaves a long one for the next run', async () => {
    let clock = 0;
    const slept: number[] = [];
    const runner = createLocalRunner({
      maxWaitSeconds: 60,
      now: () => clock,
      sleep: (ms) => {
        slept.push(ms);
        clock += ms;
        return Promise.resolve();
      },
    });
    const tries = new Map<string, number>();
    const job = {
      name: 'fetch-page',
      handler: async (j: { data: { url: string } }) => {
        const n = (tries.get(j.data.url) ?? 0) + 1;
        tries.set(j.data.url, n);
        if (j.data.url === 'short' && n === 1)
          await runner.requeue(page('short'), 30);
        if (j.data.url === 'long') await runner.requeue(page('long'), 3600);
      },
    } as unknown as JobDefinition;
    await runner.add(page('short'));
    await runner.add(page('long'));
    const result = await runner.run(job, log);
    expect(tries.get('short')).toBe(2);
    expect(tries.get('long')).toBe(1);
    expect(slept).toEqual([30_000]);
    expect(result).toEqual({ handled: 3, leftForLater: 1 });
  });
});
