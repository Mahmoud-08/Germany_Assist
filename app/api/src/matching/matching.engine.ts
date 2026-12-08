// The matching engine (GM-25): a pure function. No database, no clock, no AI. Same input, same
// output, so every rule can be tested with plain objects.
//
// Each requirement row of the program gets one Reason (met, not_met or unknown). The program's
// status comes from the reasons only:
//   any not_met  -> not_eligible
//   all met      -> eligible
//   anything else -> partially_eligible   (unknown stays unknown, it is never turned into met)
// A check_yourself reason (degree credits) is shown, but counts for neither side.
// The one exception (GM-26b): a requirement with no row is "not required" when the program's FULL
// requirement list was read (`requirementsComplete`). An explicit unknown row stays unknown.
import { z } from 'zod';
import {
  CS_SPECIALTIES,
  ENGINEERING_AREAS,
  SPECIALTY_OTHER,
  CATEGORY_CS,
  CATEGORY_ENGINEERING,
} from '../programs/taxonomy';
import { convertToGermanGrade } from '../profile/grade-conversion';
import { checkLanguage } from './language-rule';
import {
  Eligibility,
  FieldFit,
  MatchProfile,
  MatchProgram,
  MatchRequirement,
  MatchResult,
  Reason,
  RuleName,
  Verdict,
} from './matching.types';

const RULE_LABEL: Record<RuleName, string> = {
  english: 'English level',
  german: 'German level',
  gpa: 'Grade',
  gre: 'GRE',
  degree_field: 'Degree field',
  degree_credits: 'Degree credits',
};

// Rows the program does not fill in: the same answer for every rule.
function notStated(rule: RuleName): Verdict {
  return {
    outcome: 'unknown',
    code: 'not_stated',
    message: `${RULE_LABEL[rule]}: the program does not state this. Ask the university.`,
  };
}

// The DAAD import (GM-28b) adds an `unknown` row, flagged `mentionedOnPage`, when the program's
// page talks about a GRE or a grade but we have not read it. That is not "the program does not
// state this": the student should go and read the sentence (it is the row's source quote).
function mentionedOnPage(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { mentionedOnPage?: unknown }).mentionedOnPage === true
  );
}

// The shared table. Only a row that is `yes` and checkable reaches the rule's own `check`.
function judgeRow(
  rule: RuleName,
  row: MatchRequirement,
  check: (row: MatchRequirement) => Verdict,
): Verdict {
  if (row.status === 'unknown') {
    if (!mentionedOnPage(row.value)) return notStated(rule);
    return {
      outcome: 'unknown',
      code: 'mentioned_on_page',
      message: `${RULE_LABEL[rule]}: the program's page mentions this, but we have not read it closely yet. Read it on the program page.`,
    };
  }
  if (row.status === 'no') {
    return {
      outcome: 'met',
      code: 'not_required',
      message: `${RULE_LABEL[rule]}: the program does not require it.`,
    };
  }
  if (!row.isCheckable) {
    return {
      outcome: 'unknown',
      code: 'check_manually',
      message: `${RULE_LABEL[rule]}: the program states a requirement we cannot check for you. Read it on the program page.`,
    };
  }
  return check(row);
}

// A requirement list names what you need, so what it leaves out you do not need. That holds only
// when the FULL list was read; a DAAD summary can skip things.
function notListed(rule: RuleName): Verdict {
  return {
    outcome: 'met',
    code: 'not_listed',
    message: `${RULE_LABEL[rule]}: the program's full requirements do not list it, so it is not required.`,
  };
}

// One reason per row of this type. No row at all: not required if the full list was read,
// otherwise the program says nothing for us and it stays unknown.
function reasonsFor(
  rule: RuleName,
  program: MatchProgram,
  type: MatchRequirement['type'],
  check: (row: MatchRequirement) => Verdict,
): Reason[] {
  const rows = program.requirements.filter((r) => r.type === type);
  if (rows.length === 0) {
    return [
      {
        rule,
        ...(program.requirementsComplete ? notListed(rule) : notStated(rule)),
      },
    ];
  }
  return rows.map((row) => ({
    rule,
    ...judgeRow(rule, row, check),
    source: row.source,
  }));
}

const cannotCompare = (rule: RuleName): Verdict => ({
  outcome: 'unknown',
  code: 'cannot_compare',
  message: `${RULE_LABEL[rule]}: the requirement is not in a form we can check. Read it on the program page.`,
});

// ---- Grade ----------------------------------------------------------------------------------

const gpaValue = z.object({ worstAllowedGermanGrade: z.number() });

function gpaReasons(profile: MatchProfile, program: MatchProgram): Reason[] {
  const conversion =
    profile.gradingSystem && profile.gpa !== undefined
      ? convertToGermanGrade({
          system: profile.gradingSystem,
          grade: profile.gpa,
          minPass: profile.minPassGrade,
        })
      : undefined;

  // A failed degree is not a missing fact: no program takes it, so it fails even where the
  // program states no grade. Only a missing grade or pass mark stays unknown.
  if (conversion && conversion.germanGrade === null && conversion.failed) {
    return [
      {
        rule: 'gpa',
        outcome: 'not_met',
        code: 'degree_failed',
        values: { yours: profile.gpa! },
        message:
          'Your grade is below the pass mark, so the degree is not passed and no program can accept it.',
      },
    ];
  }

  return reasonsFor('gpa', program, 'gpa', (row) => {
    const parsed = gpaValue.safeParse(row.value);
    if (!parsed.success) return cannotCompare('gpa');
    if (!conversion) {
      return {
        outcome: 'unknown',
        code: 'grade_missing',
        message: 'We need your grade and grading system to check this.',
      };
    }
    if (conversion.germanGrade === null) {
      return {
        outcome: 'unknown',
        code: 'grade_not_converted',
        message: conversion.reason,
      };
    }
    // German grades: 1.0 is best, so "worst allowed 2.5" means 2.5 or better. Exactly on the
    // limit is allowed.
    const worst = parsed.data.worstAllowedGermanGrade;
    const ok = conversion.germanGrade <= worst;
    return {
      outcome: ok ? 'met' : 'not_met',
      code: ok ? 'gpa_met' : 'gpa_too_low',
      values: { required: worst, yours: conversion.germanGrade },
      message: `Needs German grade ${worst} or better, your converted grade is ${conversion.germanGrade}.`,
    };
  });
}

// ---- GRE ------------------------------------------------------------------------------------

function greReasons(profile: MatchProfile, program: MatchProgram): Reason[] {
  return reasonsFor('gre', program, 'gre', () => {
    if (profile.greStatus === 'yes') {
      return {
        outcome: 'met',
        code: 'gre_have',
        message: 'The program asks for a GRE and you have one.',
      };
    }
    // Same as a language test not taken yet: fixable, so not a final "no".
    if (profile.greStatus === 'no') {
      return {
        outcome: 'unknown',
        code: 'gre_missing',
        message: 'The program asks for a GRE and you do not have one yet.',
      };
    }
    return {
      outcome: 'unknown',
      code: 'gre_unknown',
      message: 'The program asks for a GRE. Tell us if you have one.',
    };
  });
}

// ---- Degree field ---------------------------------------------------------------------------

// Most degree rows are free text ("or a related area") and stay "check manually". A row can opt
// in to an exact check by listing field names from the profile's field list. With
// `boardDecides`, a field that is not on the list is not a "no": the program's examination board
// decides about comparable degrees, so the answer stays unknown.
const fieldValue = z.object({
  acceptedFields: z.array(z.string()).min(1),
  boardDecides: z.boolean().optional(),
});

// The credits a degree needs (ECTS) sit in their own academic_background row, marked by
// `kind: 'ects'`, so they are judged on their own and never as "degree field".
function isCreditsRow(row: MatchRequirement): boolean {
  return (
    row.type === 'academic_background' &&
    typeof row.value === 'object' &&
    row.value !== null &&
    (row.value as { kind?: unknown }).kind === 'ects'
  );
}

function fieldReasons(profile: MatchProfile, program: MatchProgram): Reason[] {
  const withoutCredits = {
    ...program,
    requirements: program.requirements.filter((r) => !isCreditsRow(r)),
  };
  return reasonsFor(
    'degree_field',
    withoutCredits,
    'academic_background',
    (row) => {
      const parsed = fieldValue.safeParse(row.value);
      if (!parsed.success) return cannotCompare('degree_field');
      const accepted = parsed.data.acceptedFields;
      if (!profile.field || profile.field === SPECIALTY_OTHER) {
        // A category without a specialty is a normal answer ("I am not sure"): ask for the
        // specialty. No category at all, or Other, is a field we cannot place.
        const known = categoryOfProfile(profile);
        return {
          outcome: 'unknown',
          code: 'field_unknown',
          message:
            known && known !== SPECIALTY_OTHER
              ? 'The program accepts only some specialties. Tell us your specialty to check it.'
              : 'The program accepts only some fields, and yours is not one we can place. Check the program page.',
        };
      }
      const values = { yours: profile.field, accepted: accepted.join(', ') };
      const boardDecides = parsed.data.boardDecides === true;
      if (accepted.includes(profile.field)) {
        return {
          outcome: 'met',
          code: 'field_accepted',
          values,
          message: boardDecides
            ? `The program names your field (${profile.field}) as relevant. The examination board still makes the final decision on your degree.`
            : `The program accepts your field (${profile.field}).`,
        };
      }
      if (boardDecides) {
        return {
          outcome: 'unknown',
          code: 'field_board_decides',
          values,
          message: `The program names ${accepted.join(', ')}. Your field (${profile.field}) is not one of them, and the examination board decides whether your degree counts. Check with the university.`,
        };
      }
      return {
        outcome: 'not_met',
        code: 'field_not_accepted',
        values,
        message: `The program accepts ${accepted.join(', ')}; your field is ${profile.field}.`,
      };
    },
  );
}

// ---- Degree credits -------------------------------------------------------------------------

// A note for the student, not a rule we judge (GM-28c). Egyptian bachelors count credit hours, not
// ECTS, and we hold no verified conversion, so only the student can compare their transcript with
// the minimum. So a credits row can neither hold a program back nor fail it. Only a row that says
// credits are not required is a plain Met. One reason per credits row; a program with no such row
// gets none, so the other cards stay as they are.
const creditsValue = z.object({
  minimumEcts: z.number(),
  usualEcts: z.number().optional(),
});

function creditsReasons(program: MatchProgram): Reason[] {
  return program.requirements.filter(isCreditsRow).map((row): Reason => {
    const verdict: Verdict =
      row.status === 'no'
        ? judgeRow('degree_credits', row, () => creditsVerdict(row.value))
        : creditsVerdict(row.value);
    return { rule: 'degree_credits', ...verdict, source: row.source };
  });
}

function creditsVerdict(value: unknown): Verdict {
  const parsed = creditsValue.safeParse(value);
  if (!parsed.success) {
    return {
      ...cannotCompare('degree_credits'),
      outcome: 'check_yourself',
    };
  }
  const { minimumEcts, usualEcts } = parsed.data;
  return {
    outcome: 'check_yourself',
    code: 'credits_not_checked',
    values: usualEcts
      ? { minimum: minimumEcts, usual: usualEcts }
      : { minimum: minimumEcts },
    message: `${RULE_LABEL.degree_credits}: needs at least ${minimumEcts} ECTS${usualEcts ? ` (${usualEcts} usually)` : ''}. We don't check this for you: compare it with your transcript, or ask the university.`,
  };
}

// How close the student's field is to the program's topic. Information only (see FieldFit).
function categoryOf(field: string): string | null {
  if (CS_SPECIALTIES.includes(field)) return CATEGORY_CS;
  if ((ENGINEERING_AREAS as readonly string[]).includes(field)) {
    return CATEGORY_ENGINEERING;
  }
  return null;
}

// The student's category: the answer itself, or (for a profile that only names a specialty) the
// category that specialty belongs to.
function categoryOfProfile(profile: MatchProfile): string | null {
  if (profile.fieldCategory) return profile.fieldCategory;
  return profile.field ? categoryOf(profile.field) : null;
}

function fieldFit(profile: MatchProfile, program: MatchProgram): FieldFit {
  const category = categoryOfProfile(profile);
  if (!category || category === SPECIALTY_OTHER) return 'unknown';
  if (profile.field && program.specialties.includes(profile.field)) {
    return 'same_specialty';
  }
  if (!program.category) return 'unknown';
  return category === program.category ? 'same_category' : 'different';
}

// ---- Status ---------------------------------------------------------------------------------

function statusOf(reasons: Reason[]): Eligibility {
  const judged = reasons.filter((r) => r.outcome !== 'check_yourself');
  if (judged.some((r) => r.outcome === 'not_met')) return 'not_eligible';
  if (judged.every((r) => r.outcome === 'met')) return 'eligible';
  return 'partially_eligible';
}

export function matchProgram(
  profile: MatchProfile,
  program: MatchProgram,
): MatchResult {
  const reasons: Reason[] = [
    ...reasonsFor('english', program, 'english_level', (row) =>
      checkLanguage(
        'english',
        row.value,
        profile.english,
        profile.taughtInEnglish,
      ),
    ),
    ...reasonsFor('german', program, 'german_level', (row) =>
      checkLanguage('german', row.value, profile.german),
    ),
    ...gpaReasons(profile, program),
    ...greReasons(profile, program),
    ...fieldReasons(profile, program),
    ...creditsReasons(program),
  ];
  return {
    status: statusOf(reasons),
    fieldFit: fieldFit(profile, program),
    reasons,
  };
}
