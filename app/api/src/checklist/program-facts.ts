// Turns a program row from the database into the few facts the checklist engine needs.
// Pure function: the service loads the rows, this decides what they mean.
import {
  ApplicationRoute,
  ApplicantGroup,
  RequirementType,
  YesNoUnknown,
} from '../generated/prisma/client';
import { ChecklistProgram } from './checklist.types';

export interface ProgramFactsRow {
  id: string;
  name: string;
  deadlines: {
    applicantGroup: ApplicantGroup;
    applicationRoute: ApplicationRoute;
  }[];
  requirements: { type: RequirementType; status: YesNoUnknown }[];
  // Set when the program's FULL requirement list was read (GM-26b). Then a missing row means
  // "not required", the same rule the matching engine uses.
  requirementsCheckedAt?: Date | null;
}

// Egyptian applicants use the non_eu rows, or the all rows if there is no non_eu row.
function egyptianRoute(deadlines: ProgramFactsRow['deadlines']) {
  const nonEu = deadlines.filter((d) => d.applicantGroup === 'non_eu');
  const rows =
    nonEu.length > 0
      ? nonEu
      : deadlines.filter((d) => d.applicantGroup === 'all');
  const routes = rows.map((d) => d.applicationRoute);

  // Intakes can differ. uni-assist wins if any intake uses it (the student needs the VPD
  // steps for that one). "direct" only when every row says so. Anything else: we do not know.
  if (routes.includes('uni_assist')) return 'uni_assist';
  if (routes.length > 0 && routes.every((r) => r === 'direct')) return 'direct';
  return 'unknown';
}

// A language test is needed unless the program says "no" for BOTH English and German levels.
// No language rows at all means "we never looked" (so a test is needed), unless the full
// requirement list was read: then the program does not list one, so it is not needed.
function needsLanguageTest(
  requirements: ProgramFactsRow['requirements'],
  fullyChecked: boolean,
) {
  const levels = requirements.filter(
    (r) => r.type === 'english_level' || r.type === 'german_level',
  );
  if (levels.length === 0) return !fullyChecked;
  return levels.some((r) => r.status !== 'no');
}

export function toChecklistProgram(row: ProgramFactsRow): ChecklistProgram {
  return {
    id: row.id,
    name: row.name,
    route: egyptianRoute(row.deadlines),
    requiresLanguageTest: needsLanguageTest(
      row.requirements,
      Boolean(row.requirementsCheckedAt),
    ),
  };
}
