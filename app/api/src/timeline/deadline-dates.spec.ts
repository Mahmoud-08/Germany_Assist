import {
  isValidMonthDay,
  lastOccurrence,
  nextOccurrence,
  toDayNumber,
  toIso,
  todayIso,
} from './deadline-dates';

const day = toDayNumber;

describe('day numbers', () => {
  it('round-trips a date and counts whole days', () => {
    expect(toIso(day('2027-07-15'))).toBe('2027-07-15');
    expect(day('2027-03-01') - day('2027-02-01')).toBe(28);
    expect(day('2028-03-01') - day('2028-02-01')).toBe(29); // 2028 is a leap year
  });

  it('turns a clock reading into a UTC date', () => {
    expect(todayIso(new Date('2026-12-15T23:30:00Z'))).toBe('2026-12-15');
  });
});

describe('nextOccurrence', () => {
  const july15 = { month: 7, day: 15 };

  it('is this year when the day has not come yet', () => {
    expect(toIso(nextOccurrence(july15, day('2027-03-01')))).toBe('2027-07-15');
  });

  it('is next year once the day has passed', () => {
    expect(toIso(nextOccurrence(july15, day('2027-07-16')))).toBe('2028-07-15');
  });

  it('counts today, because a deadline that is today is still open', () => {
    expect(toIso(nextOccurrence(july15, day('2027-07-15')))).toBe('2027-07-15');
  });

  it('uses 28 February for 29 February in a year without one', () => {
    const feb29 = { month: 2, day: 29 };
    expect(toIso(nextOccurrence(feb29, day('2027-01-10')))).toBe('2027-02-28');
    expect(toIso(nextOccurrence(feb29, day('2028-01-10')))).toBe('2028-02-29');
  });
});

describe('lastOccurrence', () => {
  it('is the same year when the day is already behind us', () => {
    expect(toIso(lastOccurrence({ month: 3, day: 1 }, day('2027-07-15')))).toBe(
      '2027-03-01',
    );
  });

  it('is the previous year when the day is later in the calendar (a window that crosses new year)', () => {
    // opens 1 November, closes 15 February: the window opened in the year before the close
    expect(
      toIso(lastOccurrence({ month: 11, day: 1 }, day('2027-02-15'))),
    ).toBe('2026-11-01');
  });
});

describe('isValidMonthDay', () => {
  it.each([
    [{ month: 7, day: 15 }, true],
    [{ month: 2, day: 29 }, true],
    [{ month: 2, day: 30 }, false],
    [{ month: 4, day: 31 }, false],
    [{ month: 13, day: 1 }, false],
    [{ month: 0, day: 1 }, false],
    [{ month: 5, day: 0 }, false],
  ])('%j is %s', (md, ok) => {
    expect(isValidMonthDay(md)).toBe(ok);
  });
});
