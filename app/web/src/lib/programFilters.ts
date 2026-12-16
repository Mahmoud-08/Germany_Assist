import type { ProgramFilters, ProgramListItem } from '../api/client';
import {
  INTAKE_OPTIONS,
  KIND_OPTIONS,
  LANGUAGE_OPTIONS,
  TUITION_OPTIONS,
  TYPE_LABEL,
  labelOf,
} from '../components/filterOptions';

// GM-69: the programs page keeps every filter in the URL (?kind=dual&tuition=none...), so a link
// can be shared. These helpers are the plain logic around it, kept apart from the components so
// they can be tested.

// Repeatable parameters: several values of one filter mean "any of them".
export const REPEATABLE = ['specialty', 'kind'] as const;

export function filtersFromParams(params: URLSearchParams): ProgramFilters {
  const one = (name: string) => params.get(name) || undefined;
  return {
    category: one('category'),
    specialty: params.getAll('specialty'),
    language: one('language'),
    intake: one('intake'),
    type: one('type'),
    kind: params.getAll('kind'),
    tuition: one('tuition'),
    q: one('q'),
    page: Number(params.get('page')) || 1,
  };
}

// One removable chip per active filter: what it says, and which URL value removing it drops.
export interface Chip {
  key: string;
  label: string;
  param: string;
  value: string;
}

export function activeChips(f: ProgramFilters): Chip[] {
  const chips: Chip[] = [];
  const add = (param: string, value: string | undefined, label: string) => {
    if (value) chips.push({ key: `${param}-${value}`, label, param, value });
  };
  add('q', f.q, `“${f.q}”`);
  add('category', f.category, f.category ?? '');
  for (const s of f.specialty ?? []) add('specialty', s, s);
  for (const k of f.kind ?? []) add('kind', k, labelOf(KIND_OPTIONS, k));
  add('intake', f.intake, labelOf(INTAKE_OPTIONS, f.intake ?? ''));
  add('tuition', f.tuition, labelOf(TUITION_OPTIONS, f.tuition ?? ''));
  add('language', f.language, labelOf(LANGUAGE_OPTIONS, f.language ?? ''));
  add('type', f.type, TYPE_LABEL[f.type ?? ''] ?? f.type ?? '');
  return chips;
}

// How many filters are on, not counting the search box (it has its own field): the number on
// the mobile "Filters" button.
export function activeFilterCount(f: ProgramFilters): number {
  return activeChips(f).filter((c) => c.param !== 'q').length;
}

// The tuition for Egyptians is known when their row (non_eu, else all) says "no", or "yes" with an
// amount. Same rule as the API's filter (program-filters.ts), so a card shown as "unknown" is
// exactly one the filter let through as unknown.
export function tuitionKnown(fees: ProgramListItem['fees']): boolean {
  const nonEu = fees.filter((f) => f.applicantGroup === 'non_eu');
  const rows = nonEu.length > 0 ? nonEu : fees.filter((f) => f.applicantGroup === 'all');
  return rows.some((f) => f.status === 'no' || (f.status === 'yes' && f.amount !== null));
}

// What a card must say it does not know, for the filters that are on: the program is listed
// because we never hide an unknown, and the student should see why.
export function unknownNotes(program: ProgramListItem, f: ProgramFilters): string[] {
  const notes: string[] = [];
  if (f.kind?.length && program.university.kind === 'unknown')
    notes.push('University type not known');
  if (f.intake && program.startTerms.length === 0) notes.push('Start not known');
  if (f.tuition && !tuitionKnown(program.fees)) notes.push('Tuition not known');
  return notes;
}
