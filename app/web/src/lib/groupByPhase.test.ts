import { describe, expect, it } from 'vitest';
import { groupByPhase } from './groupByPhase';

const item = (phase: string, id: string) => ({ step: { phase }, id });

describe('groupByPhase', () => {
  it('cuts the list into phases and keeps the order', () => {
    const groups = groupByPhase([
      item('Papers', '1'),
      item('Papers', '2'),
      item('Visa', '3'),
    ]);
    expect(groups.map((g) => g.phase)).toEqual(['Papers', 'Visa']);
    expect(groups[0].items.map((i) => i.id)).toEqual(['1', '2']);
  });

  it('returns nothing for an empty list', () => {
    expect(groupByPhase([])).toEqual([]);
  });

  it('does not merge a phase that comes back later', () => {
    const groups = groupByPhase([
      item('A', '1'),
      item('B', '2'),
      item('A', '3'),
    ]);
    expect(groups.map((g) => g.phase)).toEqual(['A', 'B', 'A']);
  });
});
