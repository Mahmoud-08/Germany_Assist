import type { Deadline } from '../api/client';

// Egyptian applicants are non-EU. Per intake, use the `non_eu` row; if there is none, the
// `all` row; if neither, nothing (the page then says "not published", it never guesses).
// An `eu` row is never shown: it does not apply to them.
export function egyptianDeadlines(deadlines: Deadline[]): Deadline[] {
  const picked: Deadline[] = [];
  for (const intake of ['winter', 'summer'] as const) {
    const rows = deadlines.filter((d) => d.intake === intake);
    const row =
      rows.find((d) => d.applicantGroup === 'non_eu') ??
      rows.find((d) => d.applicantGroup === 'all');
    if (row) picked.push(row);
  }
  return picked;
}
