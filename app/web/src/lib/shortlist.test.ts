import { describe, expect, it } from 'vitest';
import {
  addToShortlist,
  MAX_SHORTLIST,
  parseShortlist,
  removeFromShortlist,
  shortlistFromStorageEvent,
} from './shortlist';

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

describe('addToShortlist', () => {
  it('adds a new id at the end', () => {
    expect(addToShortlist(['a'], 'b')).toEqual({ ids: ['a', 'b'], added: true });
  });

  it('keeps the same list when the id is already there', () => {
    const ids = ['a'];
    const result = addToShortlist(ids, 'a');
    expect(result.added).toBe(true);
    expect(result.ids).toBe(ids);
  });

  it('refuses a new id when the list is full', () => {
    const full = Array.from({ length: MAX_SHORTLIST }, (_, i) => `id${i}`);
    const result = addToShortlist(full, 'extra');
    expect(result.added).toBe(false);
    expect(result.ids).toBe(full);
  });

  it('still says yes for an id already on a full list', () => {
    const full = Array.from({ length: MAX_SHORTLIST }, (_, i) => `id${i}`);
    expect(addToShortlist(full, 'id3').added).toBe(true);
  });
});

describe('removeFromShortlist', () => {
  it('removes the id', () => {
    expect(removeFromShortlist(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('leaves the list alone when the id is not on it', () => {
    expect(removeFromShortlist(['a'], 'x')).toEqual(['a']);
  });
});

describe('shortlistFromStorageEvent', () => {
  it('reads the new list when our key changed in another tab', () => {
    expect(shortlistFromStorageEvent('ga.shortlist', '["a","b"]')).toEqual([
      'a',
      'b',
    ]);
  });

  it('treats our key removed in another tab as an empty list', () => {
    expect(shortlistFromStorageEvent('ga.shortlist', null)).toEqual([]);
  });

  it('treats all storage cleared (key null) as an empty list', () => {
    expect(shortlistFromStorageEvent(null, null)).toEqual([]);
  });

  it('ignores other keys', () => {
    expect(shortlistFromStorageEvent('ga.profile', '{"a":1}')).toBeNull();
  });
});
