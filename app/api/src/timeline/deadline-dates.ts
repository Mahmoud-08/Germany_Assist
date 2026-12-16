// Date maths for the timeline (GM-44). Pure, whole days, always UTC: no clock, no timezone, so
// "15 July" is the same day on every server. Dates travel as 'YYYY-MM-DD'; inside the engine
// they are day numbers (days since 1970-01-01) so that adding and comparing is plain arithmetic.
const DAY_MS = 86_400_000;

export type IsoDate = string;

// A deadline in the database has no year ("15 July"): deadlines repeat every year.
export interface MonthDay {
  month: number; // 1 to 12
  day: number; // 1 to 31
}

export function toDayNumber(iso: IsoDate): number {
  const [year, month, day] = iso.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / DAY_MS;
}

export function toIso(dayNumber: number): IsoDate {
  return new Date(dayNumber * DAY_MS).toISOString().slice(0, 10);
}

// The service reads the clock once and hands the engine this string.
export function todayIso(now: Date): IsoDate {
  return now.toISOString().slice(0, 10);
}

function yearOf(dayNumber: number): number {
  return new Date(dayNumber * DAY_MS).getUTCFullYear();
}

function isLeap(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

// 31 February or month 13 is bad data: the caller treats it as "no date", never as a guess.
export function isValidMonthDay({ month, day }: MonthDay): boolean {
  if (!Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1) return false;
  const daysInMonth = new Date(Date.UTC(2000, month, 0)).getUTCDate(); // 2000 is a leap year
  return day <= daysInMonth;
}

// The day number of this month and day in the given year. 29 February in a year that has none
// is 28 February (the earlier day, so we never promise more time than the university gives).
function inYear(year: number, { month, day }: MonthDay): number {
  const real = month === 2 && day === 29 && !isLeap(year) ? 28 : day;
  return Date.UTC(year, month - 1, real) / DAY_MS;
}

// The first time this month and day comes round on or after `date`. A deadline that is today
// is still open, so today counts.
export function nextOccurrence(md: MonthDay, date: number): number {
  const year = yearOf(date);
  const thisYear = inYear(year, md);
  return thisYear >= date ? thisYear : inYear(year + 1, md);
}

// The last time this month and day came round on or before `date`.
export function lastOccurrence(md: MonthDay, date: number): number {
  const year = yearOf(date);
  const thisYear = inYear(year, md);
  return thisYear <= date ? thisYear : inYear(year - 1, md);
}
