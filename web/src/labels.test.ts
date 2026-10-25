import { describe, expect, it } from 'vitest';
import { formatDate, formatDayMonth } from './labels';

describe('formatDayMonth', () => {
  it('writes day and month name', () => {
    expect(formatDayMonth(4, 15)).toBe('15 April');
  });

  it('returns null when the month or the day is missing', () => {
    expect(formatDayMonth(null, 15)).toBeNull();
    expect(formatDayMonth(4, null)).toBeNull();
  });

  it('returns null for a month that does not exist', () => {
    expect(formatDayMonth(13, 1)).toBeNull();
  });
});

describe('formatDate', () => {
  it('writes a short British date', () => {
    // Midday UTC, so the day is the same in every timezone.
    expect(formatDate('2026-04-15T12:00:00Z')).toBe('15 Apr 2026');
  });
});
