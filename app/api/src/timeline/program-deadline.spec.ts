import { DeadlineRow, egyptianDeadline } from './program-deadline';

const row = (extra: Partial<DeadlineRow> = {}): DeadlineRow => ({
  intake: 'winter',
  applicantGroup: 'non_eu',
  opensMonth: 5,
  opensDay: 1,
  closesMonth: 7,
  closesDay: 15,
  ...extra,
});

describe('egyptianDeadline', () => {
  it('uses the non_eu row', () => {
    expect(egyptianDeadline([row()], 'winter')).toEqual({
      opens: { month: 5, day: 1 },
      closes: { month: 7, day: 15 },
    });
  });

  it('prefers non_eu over all', () => {
    const rows = [
      row({ applicantGroup: 'all', closesMonth: 6 }),
      row({ applicantGroup: 'non_eu', closesMonth: 7 }),
    ];
    expect(egyptianDeadline(rows, 'winter')?.closes.month).toBe(7);
  });

  it('falls back to the all row when there is no non_eu row', () => {
    const rows = [row({ applicantGroup: 'all', closesMonth: 6 })];
    expect(egyptianDeadline(rows, 'winter')?.closes.month).toBe(6);
  });

  it('never uses an eu row', () => {
    expect(
      egyptianDeadline([row({ applicantGroup: 'eu' })], 'winter'),
    ).toBeNull();
  });

  it('looks only at the targeted intake', () => {
    expect(egyptianDeadline([row({ intake: 'summer' })], 'winter')).toBeNull();
  });

  it('keeps a non_eu row with no dates instead of switching to an all row that has them', () => {
    const rows = [
      row({ applicantGroup: 'non_eu', closesMonth: null, closesDay: null }),
      row({ applicantGroup: 'all' }),
    ];
    expect(egyptianDeadline(rows, 'winter')).toBeNull();
  });

  it('has no opening date when the row gives none', () => {
    const only = row({ opensMonth: null, opensDay: null });
    expect(egyptianDeadline([only], 'winter')).toEqual({
      closes: { month: 7, day: 15 },
    });
  });

  it('treats an impossible date as no date', () => {
    expect(
      egyptianDeadline([row({ closesMonth: 2, closesDay: 31 })], 'winter'),
    ).toBeNull();
  });
});
