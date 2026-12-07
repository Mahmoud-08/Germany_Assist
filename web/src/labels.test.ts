import { describe, expect, it } from 'vitest';
import {
  delistedNote,
  formatCost,
  formatDate,
  formatDays,
  formatDayMonth,
} from './labels';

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

describe('formatCost', () => {
  it('writes a range, a single amount, or says unknown', () => {
    expect(formatCost({ min: 31, max: 36, currency: 'EUR' })).toBe('EUR 31 to 36');
    expect(formatCost({ min: 75, max: 75, currency: 'EUR' })).toBe('EUR 75');
    expect(formatCost(undefined)).toBe('Cost not known');
  });
});

describe('formatDays', () => {
  it('says "up to" because the number is the upper end', () => {
    expect(formatDays(14)).toBe('up to 14 days');
    expect(formatDays(1)).toBe('up to 1 day');
    expect(formatDays(undefined)).toBe('Time not known');
  });
});

describe('delistedNote', () => {
  it('says nothing for a program DAAD still lists', () => {
    expect(delistedNote(null)).toBeNull();
  });

  it('gives the date DAAD stopped listing it and what to do', () => {
    const note = delistedNote('2026-12-07T13:44:44Z');
    expect(note).toContain('since 7 Dec 2026');
    expect(note).toContain("check the university's website");
  });
});
