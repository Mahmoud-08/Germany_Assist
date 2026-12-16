// Picks the deadline an Egyptian applicant counts back from. Pure function, the same rule as
// the web's `egyptianDeadlines`: for the intake, the `non_eu` row, else the `all` row, else
// nothing. An `eu` row never applies to Egyptians.
import { ApplicantGroup, Intake } from '../generated/prisma/client';
import { isValidMonthDay, MonthDay } from './deadline-dates';
import { ProgramDeadline } from './timeline.types';

export interface DeadlineRow {
  intake: Intake;
  applicantGroup: ApplicantGroup;
  opensMonth: number | null;
  opensDay: number | null;
  closesMonth: number | null;
  closesDay: number | null;
}

function monthDay(month: number | null, day: number | null): MonthDay | null {
  if (month === null || day === null) return null;
  const md = { month, day };
  return isValidMonthDay(md) ? md : null;
}

export function egyptianDeadline(
  rows: DeadlineRow[],
  intake: Intake,
): ProgramDeadline | null {
  const ofIntake = rows.filter((r) => r.intake === intake);
  // The group rule picks the row first. A non_eu row with no dates still wins over an `all` row
  // with dates, because the non_eu row is the one that applies to Egyptians.
  const row =
    ofIntake.find((r) => r.applicantGroup === 'non_eu') ??
    ofIntake.find((r) => r.applicantGroup === 'all');
  if (!row) return null;

  const closes = monthDay(row.closesMonth, row.closesDay);
  if (!closes) return null; // no closing date, nothing to count back from
  const opens = monthDay(row.opensMonth, row.opensDay);
  return opens ? { opens, closes } : { closes };
}
