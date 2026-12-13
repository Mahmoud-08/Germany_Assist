import { describe, expect, it } from 'vitest';
import {
  addToShortlist,
  MAX_SHORTLIST,
  removeFromShortlist,
} from './shortlist';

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
