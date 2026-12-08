import { describe, expect, it } from 'vitest';
import type { MatchReason } from '../api/client';
import { openItemsLine, orderReasons } from './matches';

const reason = (
  rule: MatchReason['rule'],
  outcome: MatchReason['outcome'],
): MatchReason => ({ rule, outcome, code: 'x', message: rule });

describe('openItemsLine', () => {
  it('names each kind that is open, with its count', () => {
    expect(
      openItemsLine({ on_you: 1, ask_university: 2, read_it: 3 }),
    ).toBe("1 on your side · 2 the program doesn't state · 3 to read yourself");
  });

  it('leaves out the kinds that are zero', () => {
    expect(openItemsLine({ on_you: 0, ask_university: 4, read_it: 0 })).toBe(
      "4 the program doesn't state",
    );
  });

  it('is empty when nothing is open', () => {
    expect(openItemsLine({ on_you: 0, ask_university: 0, read_it: 0 })).toBe(
      '',
    );
  });
});

describe('orderReasons', () => {
  it('puts not met first, then unknown, then met', () => {
    const ordered = orderReasons([
      reason('english', 'met'),
      reason('gre', 'unknown'),
      reason('gpa', 'not_met'),
    ]);
    expect(ordered.map((r) => r.outcome)).toEqual(['not_met', 'unknown', 'met']);
  });

  it('puts a check-yourself note above the met rows, so it is not missed', () => {
    const ordered = orderReasons([
      reason('english', 'met'),
      reason('degree_credits', 'check_yourself'),
      reason('gre', 'unknown'),
    ]);
    expect(ordered.map((r) => r.outcome)).toEqual([
      'unknown',
      'check_yourself',
      'met',
    ]);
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
