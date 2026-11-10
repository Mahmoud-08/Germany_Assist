import type pg from 'pg';
import type { Job } from 'pg-boss';
import { describe, expect, it, vi } from 'vitest';
import { createLogger } from '../log.js';
import { heartbeat } from './heartbeat.js';
import { createJobs } from './index.js';

// Nothing here touches a database: building the list only wires things together.
const jobs = createJobs({
  boss: { send: vi.fn() },
  pool: {} as pg.Pool,
});

describe('job registry', () => {
  it('has unique queue names', () => {
    const names = jobs.map((j) => j.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('gives every schedule five cron fields', () => {
    for (const job of jobs.filter((j) => j.schedule)) {
      expect(job.schedule!.trim().split(/\s+/)).toHaveLength(5);
    }
  });

  it('includes the page fetcher, one waiting job per page, one request per site', () => {
    const fetcher = jobs.find((j) => j.name === 'fetch-page');
    expect(fetcher?.queue?.policy).toBe('short');
    expect(fetcher?.work?.localGroupConcurrency).toBe(1);
  });

  it('includes the heartbeat test job on a schedule', () => {
    expect(jobs).toContain(heartbeat);
    expect(heartbeat.schedule).toBeDefined();
  });
});

describe('heartbeat', () => {
  it('logs the job id and finishes without throwing', async () => {
    const lines: string[] = [];
    const log = createLogger((l) => lines.push(l));
    await heartbeat.handler({ id: 'job-1' } as Job<object>, log);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('heartbeat');
    expect(lines[0]).toContain('job-1');
  });
});
