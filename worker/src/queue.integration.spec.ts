// Runs against the real Docker database (local only; see vitest.integration.config.ts).
// Every run uses its own throw-away pg-boss schema, so the worker's real "pgboss" schema is untouched.
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { heartbeat } from './jobs/heartbeat.js';
import type { JobDefinition } from './jobs/types.js';
import { createLogger } from './log.js';
import { createBoss, registerJobs } from './queue.js';

const url = process.env.DATABASE_URL!;
const schema = `pgboss_test_${randomBytes(4).toString('hex')}`;
const silent = createLogger(() => undefined);
const FAST_RETRY = { retryLimit: 2, retryDelay: 1, retryBackoff: false };

async function waitFor<T>(read: () => Promise<T | undefined>, ms = 30_000) {
  const end = Date.now() + ms;
  for (;;) {
    const value = await read();
    if (value !== undefined) return value;
    if (Date.now() > end) throw new Error('timed out waiting');
    await new Promise((r) => setTimeout(r, 200));
  }
}

async function open() {
  const boss = createBoss(url, schema);
  boss.on('error', () => undefined);
  await boss.start();
  return boss;
}

describe('worker against a real database', () => {
  beforeAll(() => {
    expect(url, 'DATABASE_URL missing: copy .env.example to .env').toBeTruthy();
  });

  afterAll(async () => {
    const client = new pg.Client({ connectionString: url });
    await client.connect();
    await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await client.end();
  });

  it('retries a job that throws, and keeps working', async () => {
    const boss = await open();
    let calls = 0;
    const flaky: JobDefinition = {
      name: 'flaky',
      queue: FAST_RETRY,
      handler: () => {
        calls += 1;
        return calls === 1
          ? Promise.reject(new Error('first attempt fails'))
          : Promise.resolve();
      },
    };
    await registerJobs(boss, [flaky], silent);
    const id = (await boss.send('flaky', {}))!;
    const job = await waitFor(async () => {
      const [found] = await boss.findJobs('flaky', { id });
      return found?.state === 'completed' ? found : undefined;
    });
    expect(calls).toBe(2);
    expect(job.retryCount).toBe(1);
    await boss.stop({ graceful: true });
  });

  it('marks a job failed after the retry limit, without stopping the worker', async () => {
    const boss = await open();
    const doomed: JobDefinition = {
      name: 'doomed',
      queue: { ...FAST_RETRY, retryLimit: 1 },
      handler: () => Promise.reject(new Error('always fails')),
    };
    const fine: JobDefinition = {
      name: 'fine',
      handler: () => Promise.resolve(),
    };
    await registerJobs(boss, [doomed, fine], silent);
    const doomedId = (await boss.send('doomed', {}))!;
    await waitFor(async () => {
      const [found] = await boss.findJobs('doomed', { id: doomedId });
      return found?.state === 'failed' ? found : undefined;
    });
    // The worker is still alive: a different job still completes.
    const fineId = (await boss.send('fine', {}))!;
    await waitFor(async () => {
      const [found] = await boss.findJobs('fine', { id: fineId });
      return found?.state === 'completed' ? found : undefined;
    });
    await boss.stop({ graceful: true });
  });

  it('picks up a job queued while no worker was running (restart loses nothing)', async () => {
    const producer = await open();
    await producer.createQueue('later', FAST_RETRY);
    const id = (await producer.send('later', {}))!;
    await producer.stop({ graceful: true });

    const boss = await open();
    let ran = false;
    await registerJobs(
      boss,
      [
        {
          name: 'later',
          queue: FAST_RETRY,
          handler: () => ((ran = true), Promise.resolve()),
        },
      ],
      silent,
    );
    await waitFor(async () => {
      const [found] = await boss.findJobs('later', { id });
      return found?.state === 'completed' ? found : undefined;
    });
    expect(ran).toBe(true);
    await boss.stop({ graceful: true });
  });

  it('keeps one schedule when the worker starts twice', async () => {
    for (let start = 0; start < 2; start++) {
      const boss = await open();
      await registerJobs(boss, [heartbeat], silent);
      await boss.stop({ graceful: true });
    }
    const boss = await open();
    const schedules = await boss.getSchedules('heartbeat');
    expect(schedules).toHaveLength(1);
    expect(schedules[0].cron).toBe(heartbeat.schedule);
    await boss.stop({ graceful: true });
  });
});
