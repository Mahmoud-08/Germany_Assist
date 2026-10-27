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

// A language test is needed unless the program says "no" for BOTH English and German levels
// (or has no such requirement at all, which would be "we never looked", so we do not say no).
function needsLanguageTest(requirements: ProgramFactsRow['requirements']) {
  const levels = requirements.filter(
    (r) => r.type === 'english_level' || r.type === 'german_level',
  );
  if (levels.length === 0) return true;
  return levels.some((r) => r.status !== 'no');
}

export function toChecklistProgram(row: ProgramFactsRow): ChecklistProgram {
  return {
    id: row.id,
    name: row.name,
    route: egyptianRoute(row.deadlines),
    requiresLanguageTest: needsLanguageTest(row.requirements),
  };
}
