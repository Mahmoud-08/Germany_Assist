import { describe, expect, it } from 'vitest';
import { parseShortlist } from './shortlist';

describe('parseShortlist', () => {
  it('reads a saved list of ids', () => {
    expect(parseShortlist('["a","b"]')).toEqual(['a', 'b']);
  });

  it('returns an empty list for nothing, bad JSON or a non-array', () => {
    expect(parseShortlist(null)).toEqual([]);
    expect(parseShortlist('{oops')).toEqual([]);
    expect(parseShortlist('{"a":1}')).toEqual([]);
  });

  it('drops entries that are not strings and removes duplicates', () => {
    expect(parseShortlist('["a",1,null,"a"]')).toEqual(['a']);
  });

  it('keeps at most 20 ids, the most the API accepts', () => {
    const many = JSON.stringify(Array.from({ length: 25 }, (_, i) => `id${i}`));
    expect(parseShortlist(many)).toHaveLength(20);
  });
});
