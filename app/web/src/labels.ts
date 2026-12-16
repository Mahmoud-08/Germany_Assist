// DB values are snake/lowercase; these are the words the student reads.
// Shared by the list card and the detail page so both say the same thing.

export const TERM_LABEL: Record<string, string> = {
  winter: 'Winter',
  summer: 'Summer',
};

export const MODE_LABEL: Record<string, string> = {
  full_time: 'Full-time',
  part_time: 'Part-time',
};

export const ROUTE_LABEL: Record<string, string> = {
  uni_assist: 'via uni-assist',
  direct: 'directly at the university',
  unknown: 'route not confirmed',
};

export const FEE_LABEL: Record<string, string> = {
  tuition: 'Tuition',
  semester_contribution: 'Semester contribution',
  application_fee: 'Application fee',
  other: 'Other fee',
};

export const PER_LABEL: Record<string, string> = {
  semester: 'per semester',
  year: 'per year',
  once: 'one time',
};

export const REQUIREMENT_LABEL: Record<string, string> = {
  english_level: 'English level',
  german_level: 'German level',
  academic_background: 'Academic background',
  gpa: 'Minimum grade',
  gre: 'GRE',
  admission_test: 'Admission test',
  other: 'Other',
};

export const STATUS_LABEL: Record<string, string> = {
  yes: 'Required',
  no: 'Not required',
  unknown: 'Not known yet',
};

// Matching results (GM-26). Outcomes are words, not only colours.
export const OUTCOME_LABEL: Record<string, string> = {
  met: 'Met',
  not_met: 'Not met',
  unknown: 'Not known yet',
  check_yourself: 'Check yourself',
};

// The three kinds of "still open" on a program, in the order the card shows them.
export const OPEN_ITEM_LABEL = {
  on_you: 'on your side',
  ask_university: "the program doesn't state",
  read_it: 'to read yourself',
} as const;

export const FIT_LABEL: Record<string, string> = {
  same_specialty: 'Same specialty as your degree',
  same_category: 'Related field',
  different: 'Different field',
  unknown: 'Field fit not known',
};

export const MATCH_GROUPS = [
  {
    status: 'eligible',
    title: 'Eligible',
    meaning:
      'Every requirement we can check is met. Anything marked "Check yourself" is yours to confirm, and only the university decides.',
    empty:
      'None yet. A program only lands here when every requirement is stated and met, and many programs do not publish all of them.',
  },
  {
    status: 'partially_eligible',
    title: 'Partially eligible',
    meaning:
      'Nothing is failed, but at least one requirement is not known yet or needs you to check it. Programs that need the least from the university come first.',
    empty: 'No programs in this group.',
  },
  {
    status: 'not_eligible',
    title: 'Not eligible',
    meaning: 'At least one requirement is not met.',
    empty: 'No programs in this group.',
  },
] as const;

export const MONTH_NAME = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

// "15 April", or null when the page gave no usable date.
export function formatDayMonth(
  month: number | null,
  day: number | null,
): string | null {
  if (month === null || day === null) return null;
  const name = MONTH_NAME[month - 1];
  return name ? `${day} ${name}` : null;
}

// UTC, because a plain date ('2027-03-03') means midnight UTC: in a timezone west of Greenwich
// the local time is still the day before.
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

// GM-28d: a program DAAD stopped listing is hidden from the list and matching, but its page still
// opens (a saved shortlist can point at it). null = still listed, no note.
export function delistedNote(delistedAt: string | null): string | null {
  if (!delistedAt) return null;
  return `DAAD no longer lists this program (since ${formatDate(delistedAt)}). It may have closed or changed: check the university's website before you apply.`;
}

// "EUR 31 to 36", "EUR 75", or a plain "Cost not known". Amounts are plain numbers from the
// content files; we never add costs up, because many are unknown.
export function formatCost(
  cost: { min: number; max: number; currency: string } | undefined,
): string {
  if (!cost) return 'Cost not known';
  return cost.min === cost.max
    ? `${cost.currency} ${cost.min}`
    : `${cost.currency} ${cost.min} to ${cost.max}`;
}

// estimated_days is the upper end of the range we know, so say "up to".
export function formatDays(days: number | undefined): string {
  if (days === undefined) return 'Time not known';
  return `up to ${days} ${days === 1 ? 'day' : 'days'}`;
}
