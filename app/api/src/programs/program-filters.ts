import { Prisma } from '../generated/prisma/client';
import {
  INTAKE_FILTERS,
  TUITION_FILTERS,
  type ListProgramsQuery,
} from './dto/list-programs.query';

// GM-69: the conditions for the three filters where our data can be MISSING: institution group,
// start term, tuition. Plain code, no AI.
//
// Trust over completeness: a program whose value we do not know is never hidden. So each filter
// gives two conditions:
//   - match:   we know the value and it is what the student asked for;
//   - unknown: we do not know the value.
// The list shows "match OR unknown" (the card says what is unknown); counting "match" alone gives
// the honest split "84 match · 12 unknown".

export interface FilterPart {
  match: Prisma.ProgramWhereInput;
  unknown: Prisma.ProgramWhereInput;
}

// ---- institution group (university.kind) ----------------------------------------------------
export function kindPart(kinds: string[]): FilterPart {
  return {
    match: { university: { kind: { in: kinds as never } } },
    unknown: { university: { kind: 'unknown' } },
  };
}

// ---- start term (program.start_terms) -------------------------------------------------------
const INTAKE_CONDITION = {
  winter: { startTerms: { has: 'winter' } },
  summer: { startTerms: { has: 'summer' } },
  both: { startTerms: { hasEvery: ['winter', 'summer'] } },
} satisfies Record<(typeof INTAKE_FILTERS)[number], Prisma.ProgramWhereInput>;

export function intakePart(
  intakes: (typeof INTAKE_FILTERS)[number][],
): FilterPart {
  return {
    // Several values mean "any of them".
    match: { OR: intakes.map((i) => INTAKE_CONDITION[i]) },
    unknown: { startTerms: { isEmpty: true } },
  };
}

// ---- tuition (fee rows) -----------------------------------------------------------------------
// The Egyptian rule (CLAUDE.md): the non_eu rows, or the "all" rows if there is no non_eu row.
// Every tuition row is per semester in EUR (checked 2026-12-16: 258 amounts, all "semester").
type FeeRow = Prisma.FeeWhereInput;

function egyptianTuition(row: FeeRow): Prisma.ProgramWhereInput {
  return {
    OR: [
      { fees: { some: { kind: 'tuition', applicantGroup: 'non_eu', ...row } } },
      {
        AND: [
          { fees: { none: { kind: 'tuition', applicantGroup: 'non_eu' } } },
          {
            fees: { some: { kind: 'tuition', applicantGroup: 'all', ...row } },
          },
        ],
      },
    ],
  };
}

// A row that says "no tuition": status no, or a stated amount of 0.
const FREE: FeeRow = {
  OR: [{ status: 'no' }, { status: 'yes', amount: 0 }],
};
const upTo = (max: number): FeeRow => ({
  OR: [FREE, { status: 'yes', amount: { lte: max } }],
});
const TUITION_ROW = {
  none: FREE,
  max500: upTo(500),
  max5000: upTo(5000),
  max10000: upTo(10000),
} satisfies Record<(typeof TUITION_FILTERS)[number], FeeRow>;

// Known = the Egyptian row says "no", or says "yes" with an amount. Everything else (status
// unknown, "yes" without an amount, no row for Egyptians at all) is unknown.
const KNOWN: FeeRow = {
  OR: [{ status: 'no' }, { status: 'yes', amount: { not: null } }],
};

export function tuitionPart(
  bucket: (typeof TUITION_FILTERS)[number],
): FilterPart {
  return {
    match: egyptianTuition(TUITION_ROW[bucket]),
    unknown: { NOT: egyptianTuition(KNOWN) },
  };
}

// ---- all three together ----------------------------------------------------------------------
export function filterParts(query: ListProgramsQuery): FilterPart[] {
  const parts: FilterPart[] = [];
  if (query.kind?.length) parts.push(kindPart(query.kind));
  if (query.intake?.length) parts.push(intakePart(query.intake));
  if (query.tuition) parts.push(tuitionPart(query.tuition));
  return parts;
}
