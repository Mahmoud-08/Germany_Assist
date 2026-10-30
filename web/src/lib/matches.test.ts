import { describe, expect, it } from 'vitest';
import type { MatchReason } from '../api/client';
import { orderReasons } from './matches';

const reason = (
  rule: MatchReason['rule'],
  outcome: MatchReason['outcome'],
): MatchReason => ({ rule, outcome, code: 'x', message: rule });

describe('orderReasons', () => {
  it('puts not met first, then unknown, then met', () => {
    const ordered = orderReasons([
      reason('english', 'met'),
      reason('gre', 'unknown'),
      reason('gpa', 'not_met'),
    ]);
    expect(ordered.map((r) => r.outcome)).toEqual(['not_met', 'unknown', 'met']);
  });

  it('keeps the engine order inside one outcome', () => {
    const ordered = orderReasons([
      reason('english', 'unknown'),
      reason('german', 'unknown'),
      reason('gre', 'unknown'),
    ]);
    expect(ordered.map((r) => r.rule)).toEqual(['english', 'german', 'gre']);
  });

  it('does not change the list it was given', () => {
    const input = [reason('english', 'met'), reason('gpa', 'not_met')];
    orderReasons(input);
    expect(input.map((r) => r.rule)).toEqual(['english', 'gpa']);
  });
});
