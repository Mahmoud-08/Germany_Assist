// When NOT to believe DAAD (GM-28d). Pure rules, checked before anything is written. A rule that
// fails gives one plain sentence; a run with any sentence is refused and changes nothing.
//
// The numbers are first guesses (2026-12-02), named here so they are easy to tune. Reasoning:
//   - a real week on DAAD moves a scope by a few programs (467 -> 474 in a month), never by 10%;
//   - a glitch or a changed filter tends to drop many programs at once, a real week drops a few;
//   - a new yearly edition or a redesign changes most pages at once: a person must look first.
import { ParsedProgram } from './daad.parser';

export const GUARD = {
  // A scope's count may move at most this share from the last accepted run.
  maxScopeCountChange: 0.1,
  // At most this share of the programs shown in the app may disappear in one run.
  maxRemovedShare: 0.05,
  // A real DAAD detail page is 49 KB or more (smallest of 716, 2026-11-01).
  minPageBytes: 20_000,
  // Page re-read: more changed pages than this share means "look first" (can be overridden).
  maxChangedPageShare: 0.2,
  // Page re-read: more unreadable pages than this share means the parser no longer fits the pages.
  maxUnreadablePageShare: 0.05,
} as const;

const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;

export interface ScopeResult {
  name: string;
  numResults: number;
  rows: number;
}

export function checkList(input: {
  scopes: ScopeResult[];
  // Counts of the last accepted list, per scope. Missing = first run, nothing to compare with.
  previousCounts: Record<string, number> | null;
  // Programs the app shows now (not hidden), and how many of them the new list no longer has.
  shownCount: number;
  removedCount: number;
}): string[] {
  const refusals: string[] = [];
  for (const scope of input.scopes) {
    if (scope.numResults === 0) {
      refusals.push(`${scope.name}: DAAD returned 0 programs`);
    }
    if (scope.rows !== scope.numResults) {
      refusals.push(
        `${scope.name}: DAAD says ${scope.numResults} programs but sent ${scope.rows}`,
      );
    }
    const before = input.previousCounts?.[scope.name];
    if (before !== undefined && before > 0) {
      const change = Math.abs(scope.numResults - before) / before;
      if (change > GUARD.maxScopeCountChange) {
        refusals.push(
          `${scope.name}: ${before} -> ${scope.numResults} programs (${pct(change)}, more than ${pct(GUARD.maxScopeCountChange)})`,
        );
      }
    }
  }
  if (input.shownCount > 0) {
    const share = input.removedCount / input.shownCount;
    if (share > GUARD.maxRemovedShare) {
      refusals.push(
        `${input.removedCount} of ${input.shownCount} programs would disappear (${pct(share)}, more than ${pct(GUARD.maxRemovedShare)})`,
      );
    }
  }
  return refusals;
}

// Every program in the list must have at least one area from the filter tree. If not, DAAD has an
// area we do not know, and the program's category would be wrong.
export function checkTagCoverage(
  listedIds: Iterable<number>,
  areaOf: (id: number) => string[],
): string[] {
  const missing = [...listedIds].filter((id) => areaOf(id).length === 0);
  return missing.length === 0
    ? []
    : [
        `${missing.length} program(s) have no area in DAAD's filters (an area we do not know?): ${missing.slice(0, 10).join(', ')}`,
      ];
}

// One detail page: is it really that program's page, and could we read it? A refused page is never
// used; the page we accepted before stays.
export function checkPage(
  id: number,
  html: string,
  parsed: ParsedProgram | null,
): string | null {
  const bytes = Buffer.byteLength(html);
  if (bytes < GUARD.minPageBytes) {
    return `${id}: page is only ${bytes} bytes`;
  }
  // Every real page links to itself (checked on all 716 saved pages, 2026-12-02).
  if (!new RegExp(`detail(%2F|/)${id}(%2F|/)`).test(html)) {
    return `${id}: the page does not mention its own id`;
  }
  if (!parsed) return `${id}: the page could not be parsed`;
  if (!parsed.name) return `${id}: no program name on the page`;
  if (!parsed.universityName) return `${id}: no university on the page`;
  if (parsed.quote === null) return `${id}: no teaching-language quote`;
  return null;
}

// A block that was on the page and is now empty is more often a page problem than a real change
// (a program does not stop having fees or deadlines). Such a change waits for a person.
export function lostBlocks(
  before: ParsedProgram,
  after: ParsedProgram,
): string[] {
  const languages = (p: ParsedProgram) =>
    p.requirements.filter(
      (r) => r.type === 'english_level' || r.type === 'german_level',
    ).length;
  const lost: string[] = [];
  if (before.fees.length > 0 && after.fees.length === 0) lost.push('fees');
  if (before.deadlines.length > 0 && after.deadlines.length === 0) {
    lost.push('deadlines');
  }
  if (languages(before) > 0 && languages(after) === 0) {
    lost.push('language requirements');
  }
  return lost;
}

// The whole page re-read. `acceptMassChange` is the person's "I read the report, apply it" (the new
// edition every August); it lifts only the changed-pages rule, never the unreadable one, because
// many unreadable pages mean the parser is wrong, and applying would store wrong facts.
export function checkPageRun(input: {
  total: number;
  changed: number;
  unreadable: number;
  acceptMassChange: boolean;
}): string[] {
  const refusals: string[] = [];
  if (input.total === 0) return ['no pages to read'];
  const changedShare = input.changed / input.total;
  if (!input.acceptMassChange && changedShare > GUARD.maxChangedPageShare) {
    refusals.push(
      `${input.changed} of ${input.total} pages changed (${pct(changedShare)}, more than ${pct(GUARD.maxChangedPageShare)}): read the report, then re-run with --from-run <id> --accept-mass-change`,
    );
  }
  const unreadableShare = input.unreadable / input.total;
  if (unreadableShare > GUARD.maxUnreadablePageShare) {
    refusals.push(
      `${input.unreadable} of ${input.total} pages could not be read (${pct(unreadableShare)}, more than ${pct(GUARD.maxUnreadablePageShare)}): the parser may no longer fit DAAD's pages`,
    );
  }
  return refusals;
}
