// What changed on DAAD (GM-28d). Pure functions: no database, no network, so every rule has a
// plain unit test. Two levels:
//   - the LIST: which programs are new, gone, or back;
//   - one PROGRAM: which facts differ between the page we accepted before and the page now.
// Both pages are read by the same parser, so a difference is a real difference on the page, never
// a difference between the parser and a hand-entered row.
import { ParsedProgram } from './daad.parser';
import { ProgramTopics } from './daad.topics';

export interface KnownProgram {
  daadRef: number;
  delisted: boolean;
}

export interface ListDiff {
  added: number[]; // in DAAD's filters, not in our database at all
  removed: number[]; // shown in the app, no longer in the filters
  returned: number[]; // hidden earlier, back in the filters
}

export function diffList(
  known: KnownProgram[],
  current: Iterable<number>,
): ListDiff {
  const now = new Set(current);
  const byRef = new Map(known.map((k) => [k.daadRef, k]));
  const sorted = (ids: number[]) => ids.sort((a, b) => a - b);
  return {
    added: sorted([...now].filter((id) => !byRef.has(id))),
    removed: sorted(
      known
        .filter((k) => !k.delisted && !now.has(k.daadRef))
        .map((k) => k.daadRef),
    ),
    returned: sorted(
      known
        .filter((k) => k.delisted && now.has(k.daadRef))
        .map((k) => k.daadRef),
    ),
  };
}

export interface FieldChange {
  field: string;
  before: unknown;
  after: unknown;
  // True when only the quoted sentence changed and the stored value is the same.
  wordingOnly: boolean;
}

// The plain program fields, compared as values.
const PROGRAM_FIELDS = [
  'name',
  'universityName',
  'universityCity',
  'edition',
  'degreeType',
  'teachingLanguages',
  'studyModes',
  'startTerms',
  'durationSemesters',
  'officialUrl',
  'universityWebsite',
  'extra',
] as const;

// The fact lists. Each row is compared without its quote first (the value), then with it (the
// wording). Order on the page does not matter, so rows are sorted before comparing.
const FACT_LISTS = ['fees', 'requirements', 'deadlines'] as const;

// JSON with sorted keys, so { a, b } and { b, a } compare equal.
export function stable(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v as Record<string, unknown>).sort(([a], [b]) =>
            a.localeCompare(b),
          ),
        )
      : v,
  );
}

// The row as a value: the quote is replaced by nothing, so only the facts are compared.
const withoutQuote = <T extends { quote: string }>(rows: T[]) =>
  rows.map((row) => stable({ ...row, quote: undefined })).sort();
const withQuote = (rows: object[]) => rows.map((r) => stable(r)).sort();

export function diffProgram(
  before: ParsedProgram,
  after: ParsedProgram,
): FieldChange[] {
  const changes: FieldChange[] = [];
  for (const field of PROGRAM_FIELDS) {
    if (stable(before[field]) !== stable(after[field])) {
      changes.push({
        field,
        before: before[field],
        after: after[field],
        wordingOnly: false,
      });
    }
  }
  if (before.quote !== after.quote) {
    changes.push({
      field: 'quote',
      before: before.quote,
      after: after.quote,
      wordingOnly: true,
    });
  }
  for (const list of FACT_LISTS) {
    const a = before[list] as Array<{ quote: string }>;
    const b = after[list] as Array<{ quote: string }>;
    const valueChanged = stable(withoutQuote(a)) !== stable(withoutQuote(b));
    if (valueChanged || stable(withQuote(a)) !== stable(withQuote(b))) {
      changes.push({
        field: list,
        before: a,
        after: b,
        wordingOnly: !valueChanged,
      });
    }
  }
  return changes;
}

// The topic columns as the database has them now, against what DAAD's filters say now. Topics come
// from the filters, not the page, so they are compared with the stored row.
export type StoredTopics = Pick<
  ProgramTopics,
  'category' | 'specialties' | 'subjectGroup' | 'areaOfStudy' | 'subjects'
>;
const TOPIC_FIELDS = [
  'category',
  'specialties',
  'subjectGroup',
  'areaOfStudy',
  'subjects',
] as const;

export function diffTopics(
  stored: StoredTopics,
  now: ProgramTopics,
): FieldChange[] {
  const sortedIfList = (v: unknown) =>
    Array.isArray(v) ? [...(v as string[])].sort() : v;
  return TOPIC_FIELDS.filter(
    (f) => stable(sortedIfList(stored[f])) !== stable(sortedIfList(now[f])),
  ).map((field) => ({
    field,
    before: stored[field],
    after: now[field],
    wordingOnly: false,
  }));
}
