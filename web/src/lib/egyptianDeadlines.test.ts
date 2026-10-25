import { describe, expect, it } from 'vitest';
import type { ApplicantGroup, Deadline } from '../api/client';
import { egyptianDeadlines } from './egyptianDeadlines';

// Only intake and applicantGroup matter to the function; the rest is filler to satisfy the type.
function deadline(
  intake: Deadline['intake'],
  applicantGroup: ApplicantGroup,
  id = `${intake}-${applicantGroup}`,
): Deadline {
  return {
    id,
    intake,
    applicantGroup,
    opensMonth: null,
    opensDay: null,
    closesMonth: 7,
    closesDay: 15,
    applicationRoute: 'unknown',
    applicationUrl: null,
    source: { url: 'https://example.org', quote: 'q', fetchedAt: '2026-10-25' },
  };
}

describe('egyptianDeadlines', () => {
  it('prefers the non_eu row over the all row', () => {
    const rows = [deadline('winter', 'all'), deadline('winter', 'non_eu')];
    expect(egyptianDeadlines(rows).map((d) => d.id)).toEqual(['winter-non_eu']);
  });

  it('falls back to the all row when there is no non_eu row', () => {
    const rows = [deadline('winter', 'eu'), deadline('winter', 'all')];
    expect(egyptianDeadlines(rows).map((d) => d.id)).toEqual(['winter-all']);
  });

  it('never shows an eu row, so an eu-only intake gives nothing', () => {
    expect(egyptianDeadlines([deadline('winter', 'eu')])).toEqual([]);
  });

  it('picks winter and summer independently, winter first', () => {
    const rows = [
      deadline('summer', 'non_eu'),
      deadline('winter', 'all'),
      deadline('summer', 'all'),
    ];
    expect(egyptianDeadlines(rows).map((d) => d.id)).toEqual([
      'winter-all',
      'summer-non_eu',
    ]);
  });

  it('returns nothing for no deadlines', () => {
    expect(egyptianDeadlines([])).toEqual([]);
  });

  it('does not change the list it was given', () => {
    const rows = [deadline('summer', 'all'), deadline('winter', 'non_eu')];
    const copy = [...rows];
    egyptianDeadlines(rows);
    expect(rows).toEqual(copy);
  });
});
