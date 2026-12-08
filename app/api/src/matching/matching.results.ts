// Pure helpers around the engine (GM-26): which programs the student's preferences hide, and how
// the results are grouped and ordered. No database, so the rules are tested with plain objects.
import { LANGUAGE_FILTERS } from '../programs/dto/list-programs.query';
import { needsUniversity, OpenItems } from './matching.open-items';
import { Eligibility, FieldFit } from './matching.types';

// The two preference answers of the profile that act as filters.
export interface MatchPreferences {
  targetIntake?: string;
  preferences?: { languageOfInstruction?: (typeof LANGUAGE_FILTERS)[number] };
}

export interface PreferenceProgram {
  startTerms: string[];
  teachingLanguages: string[];
}

// Same three-way meaning as the language filter on the list page: "English only" excludes
// programs that also teach in German.
function teachesIn(
  choice: (typeof LANGUAGE_FILTERS)[number],
  languages: string[],
): boolean {
  const english = languages.includes('English');
  const german = languages.includes('German');
  if (choice === 'english_only') return english && !german;
  if (choice === 'german_only') return german && !english;
  return english && german;
}

// Preferences hide a program only when the program's data clearly does not fit. An empty list
// means "not known", and unknown is not a mismatch, so the program stays.
export function fitsPreferences(
  profile: MatchPreferences,
  program: PreferenceProgram,
): boolean {
  const { targetIntake } = profile;
  if (
    targetIntake &&
    program.startTerms.length > 0 &&
    !program.startTerms.includes(targetIntake)
  ) {
    return false;
  }
  const language = profile.preferences?.languageOfInstruction;
  if (
    language &&
    program.teachingLanguages.length > 0 &&
    !teachesIn(language, program.teachingLanguages)
  ) {
    return false;
  }
  return true;
}

// Closest field first. It only orders programs inside a group: it never moves one between groups.
const FIT_ORDER: Record<FieldFit, number> = {
  same_specialty: 0,
  same_category: 1,
  unknown: 2,
  different: 3,
};

export interface GroupableResult {
  status: Eligibility;
  fieldFit: FieldFit;
  openItems: OpenItems;
  program: { id: string; name: string };
}

export interface PageQuery {
  status?: Eligibility;
  page: number;
  limit: number;
}

// The sizes of the full groups, before paging (the page shows "Eligible (12)" even when it only
// holds the first 20).
export function totalsOf<T>(
  groups: Record<Eligibility, T[]>,
): Record<Eligibility, number> {
  return {
    eligible: groups.eligible.length,
    partially_eligible: groups.partially_eligible.length,
    not_eligible: groups.not_eligible.length,
  };
}

// Cuts one page out of each group. With a status only that group is filled (the page asked for);
// without one, every group gives its first page. A page past the end is empty, not an error.
export function pageOfGroups<T>(
  groups: Record<Eligibility, T[]>,
  { status, page, limit }: PageQuery,
): Record<Eligibility, T[]> {
  const cut = (list: T[], at: number) =>
    list.slice((at - 1) * limit, at * limit);
  return {
    eligible:
      !status || status === 'eligible'
        ? cut(groups.eligible, status ? page : 1)
        : [],
    partially_eligible:
      !status || status === 'partially_eligible'
        ? cut(groups.partially_eligible, status ? page : 1)
        : [],
    not_eligible:
      !status || status === 'not_eligible'
        ? cut(groups.not_eligible, status ? page : 1)
        : [],
  };
}

// How many "partially eligible" programs wait only for the student's own answers: nothing is open
// that the program or the university has to settle. Counted on the full group, before paging.
export function onlyOnYouCount(
  partiallyEligible: { openItems: OpenItems }[],
): number {
  return partiallyEligible.filter(
    ({ openItems }) => openItems.on_you > 0 && needsUniversity(openItems) === 0,
  ).length;
}

// All three groups are always present, even when empty: the page explains an empty group
// (for example "eligible") instead of silently dropping it. Inside a group the order is: fewest
// things only the university can settle, then fewest things on the student's side, then the
// closest field, then name. None of it moves a program between groups.
export function groupResults<T extends GroupableResult>(
  items: T[],
): Record<Eligibility, T[]> {
  const groups: Record<Eligibility, T[]> = {
    eligible: [],
    partially_eligible: [],
    not_eligible: [],
  };
  for (const item of items) groups[item.status].push(item);
  for (const list of Object.values(groups)) {
    list.sort(
      (a, b) =>
        needsUniversity(a.openItems) - needsUniversity(b.openItems) ||
        a.openItems.on_you - b.openItems.on_you ||
        FIT_ORDER[a.fieldFit] - FIT_ORDER[b.fieldFit] ||
        a.program.name.localeCompare(b.program.name) ||
        a.program.id.localeCompare(b.program.id),
    );
  }
  return groups;
}
