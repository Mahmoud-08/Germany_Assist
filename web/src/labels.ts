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

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
