import { describe, expect, it } from 'vitest';
import { createLogger } from './log.js';

describe('createLogger', () => {
  const fixed = () => new Date('2026-11-02T10:00:00.000Z');

  it('writes time, level and message on one line', () => {
    const lines: string[] = [];
    createLogger((l) => lines.push(l), fixed).info('hello');
    expect(lines).toEqual(['2026-11-02T10:00:00.000Z INFO hello']);
  });

  it('appends data as JSON', () => {
    const lines: string[] = [];
    createLogger((l) => lines.push(l), fixed).error('boom', { jobId: 'a1' });
    expect(lines).toEqual([
      '2026-11-02T10:00:00.000Z ERROR boom {"jobId":"a1"}',
    ]);
  });
});
