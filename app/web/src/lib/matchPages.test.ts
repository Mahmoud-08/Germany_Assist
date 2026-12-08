import { describe, expect, it } from 'vitest';
import type { MatchItem } from '../api/client';
import {
  moreLabel,
  NO_MORE,
  remaining,
  visibleItems,
  type MorePages,
} from './matchPages';

// Only the id matters to these functions; the cast keeps the test short.
const item = (id: string) => ({ program: { id } }) as unknown as MatchItem;
const ids = (items: MatchItem[]) => items.map((i) => i.program.id);

describe('visibleItems', () => {
  it('shows only the first page when nothing more was loaded', () => {
    expect(ids(visibleItems([item('a'), item('b')]))).toEqual(['a', 'b']);
    expect(ids(visibleItems([item('a')], NO_MORE))).toEqual(['a']);
  });

  it('adds the loaded pages after the first page, in order', () => {
    const more: MorePages = {
      items: [item('c'), item('d')],
      page: 2,
      loading: false,
    };
    expect(ids(visibleItems([item('a'), item('b')], more))).toEqual([
      'a',
      'b',
      'c',
      'd',
    ]);
  });

  it('does not change the lists it was given', () => {
    const first = [item('a')];
    const more: MorePages = { items: [item('b')], page: 2, loading: false };
    visibleItems(first, more);
    expect(first).toHaveLength(1);
    expect(more.items).toHaveLength(1);
  });
});

describe('remaining and moreLabel', () => {
  it('counts what is still hidden, never below zero', () => {
    expect(remaining(715, 20)).toBe(695);
    expect(remaining(20, 20)).toBe(0);
    expect(remaining(3, 5)).toBe(0);
  });

  it('never promises more than are left', () => {
    expect(moreLabel(695, 20)).toBe('Show 20 more');
    expect(moreLabel(7, 20)).toBe('Show 7 more');
  });
});
