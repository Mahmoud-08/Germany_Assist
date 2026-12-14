import { z } from 'zod';
import { CEFR_LEVELS, FIELD_NAMES } from './taxonomy.js';

// Two layers of checking (GM-31):
//
// 1. ANSWER schema: the shape Claude must answer in. It is sent to the API as structured output,
//    so the model cannot leave it, and we check it again with zod. If the answer does not fit
//    (not JSON, a field missing, cut off), the whole answer is invalid: asked again once, then
//    discarded. Nothing from an invalid answer is stored.
// 2. FACT rules: stricter rules per fact (a German grade between 1.0 and 4.0, field names from
//    our list, a quote long enough to be a real sentence). A fact that breaks one is dropped on
//    its own and counted; the other facts of the answer are kept.
//
// The answer schema avoids unions and min/max limits on purpose: structured output supports
// only part of JSON Schema, and a flat object per topic is easy for the model to fill. Missing
// values are `null`, not left out, for the same reason.

const STATUS = z
  .enum(['yes', 'no', 'unknown'])
  .describe(
    'yes = required or stated; no = the page says explicitly it is NOT required; unknown = mentioned but unclear',
  );

// Every fact: one exact quote from one page.
const base = {
  status: STATUS,
  quote: z
    .string()
    .describe(
      'Copied character for character from the page, in its original language. One sentence or a short passage.',
    ),
  pageId: z.string().describe('The id of the page the quote is on, e.g. "P3"'),
  note: z
    .string()
    .nullable()
    .describe(
      'Your own short remark, in English, or null. Never a fact without a quote.',
    ),
};

const languageFact = z.object({
  ...base,
  cefr: z.enum(CEFR_LEVELS).nullable(),
  accepted: z.array(
    z.object({
      test: z
        .string()
        .describe('Test name as written, e.g. "IELTS Academic", "TOEFL iBT"'),
      overall: z.number().nullable().describe('Minimum overall score, or null'),
      level: z
        .string()
        .nullable()
        .describe(
          'Minimum level for tests with levels, e.g. "B2" for telc, or null',
        ),
      sections: z
        .array(z.object({ name: z.string(), minimum: z.number() }))
        .describe('Minimum per section (e.g. writing 6.0), empty if none'),
    }),
  ),
  listIsExhaustive: z
    .boolean()
    .describe(
      'false when the list says "e.g.", "insbesondere", "such as" or similar',
    ),
  moiAccepted: z
    .boolean()
    .nullable()
    .describe(
      'true only if the page says a degree taught in English replaces the test',
    ),
  submitLater: z
    .boolean()
    .nullable()
    .describe(
      'true only if the page says the proof can be handed in after admission or enrolment',
    ),
  submitLaterNote: z
    .string()
    .nullable()
    .describe('Until when, in your words, or null'),
});

const gradeFact = z.object({
  ...base,
  asWritten: z.string().describe("The grade rule in the page's own words"),
  worstAllowedGermanGrade: z
    .number()
    .nullable()
    .describe(
      'Only when the page states a grade on the GERMAN scale (1.0 best, 4.0 pass), e.g. "2.5 or better" gives 2.5. Null for percentages, rankings, GPA or words like "good".',
    ),
});

const greFact = z.object({
  ...base,
  strength: z.enum(['required', 'recommended', 'optional']),
});

const degreeFieldFact = z.object({
  ...base,
  fieldsAsWritten: z
    .array(z.string())
    .describe('The degree fields exactly as the page names them'),
  acceptedFields: z
    .array(z.string())
    .describe(
      'Only names from the FIELD NAMES list that clearly match a field the page names. Empty if none match.',
    ),
  listIsExhaustive: z
    .boolean()
    .describe(
      'false when the page says "amongst others", "e.g.", "such as", "insbesondere", "comparable", "related" or similar, so degrees not named may also qualify. true only when the page gives a closed list.',
    ),
  boardDecides: z
    .boolean()
    .describe(
      'true only when THIS page says a committee or board decides about other or related degrees; false when the page does not say so',
    ),
});

const ectsFact = z.object({
  ...base,
  minimumEcts: z
    .number()
    .describe('The smallest number of ECTS credits the bachelor must have'),
  usualEcts: z
    .number()
    .nullable()
    .describe(
      'A higher usual number if the page gives one (e.g. "usually 210"), else null',
    ),
});

const routeFact = z.object({
  ...base,
  route: z
    .enum(['uni_assist', 'direct', 'both'])
    .describe('How applicants from outside the EU apply'),
  vpd: z
    .enum(['yes', 'no', 'unknown'])
    .describe(
      'Is a uni-assist VPD (preliminary review documentation) required?',
    ),
});

// GM-67: the owner's fixed checklist of standard application items (the page section in GM-68
// shows each one as Required, Optional, Not required or Not stated), plus `other` for anything
// else a page names. Language levels, GRE, ECTS and the route keep their own topics for the
// matching engine; the items here say whether a PROOF of them has to be handed in.
export const DOCUMENT_KINDS = [
  'degree_certificate',
  'transcript',
  'english_proof',
  'german_proof',
  'aps',
  'uni_assist_vpd',
  'gre_gmat',
  'cv',
  'motivation_letter',
  'recommendation',
  'module_descriptions',
  'ects_rules',
  'work_experience',
  'aptitude_test_interview',
  'application_fee',
  'certified_copies_translations',
  'passport',
  'other',
] as const;

const documentFact = z.object({
  ...base,
  kind: z.enum(DOCUMENT_KINDS),
  nameAsWritten: z
    .string()
    .describe('The item as the page names it, in its original language'),
  description: z
    .string()
    .describe(
      'One short sentence in English: what exactly is asked for (e.g. "Certified copy, in German or English")',
    ),
  optional: z
    .boolean()
    .describe(
      'true only when the page says the item is optional, recommended or "if available"; false when it is required',
    ),
});

// GM-67: the admissions office's email address, only as a page writes it.
const admissionsContactFact = z.object({
  ...base,
  email: z
    .string()
    .describe(
      'The email address exactly as written on the page; it must appear inside the quote',
    ),
  officeAsWritten: z
    .string()
    .nullable()
    .describe(
      'The office as the page names it, e.g. "International Office", or null',
    ),
});

// One list per topic. A topic that no page mentions stays an empty list.
export const AnswerSchema = z.object({
  english: z.array(languageFact),
  german: z.array(languageFact),
  grade: z.array(gradeFact),
  gre: z.array(greFact),
  degree_field: z.array(degreeFieldFact),
  ects: z.array(ectsFact),
  application_route: z.array(routeFact),
  document: z.array(documentFact),
  admissions_contact: z.array(admissionsContactFact),
});

export type Answer = z.infer<typeof AnswerSchema>;
export type Topic = keyof Answer;
export const TOPICS = Object.keys(AnswerSchema.shape) as Topic[];

// ---------------------------------------------------------------------------------------------
// Fact rules. Each returns the value we store (the shapes the matching engine reads, see
// app/api/src/matching/language-rule.ts and matching.engine.ts), or the reason it is dropped.

export const MIN_QUOTE_LENGTH = 15;
export const MAX_QUOTE_LENGTH = 1000;

export type DropReason =
  | 'unknown_page'
  | 'quote_too_short'
  | 'quote_too_long'
  | 'quote_not_found'
  | 'value_invalid'
  // GM-67: a program gets one admissions contact; any further one is dropped.
  | 'extra_contact';

type Checked =
  | { ok: true; value: Record<string, unknown> | null }
  | { ok: false; reason: DropReason };

const invalid: Checked = { ok: false, reason: 'value_invalid' };

// Leaves out null, so an absent value looks the same as in the hand-entered seed rows.
function compact(obj: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== null && v !== undefined),
  );
}

const nonEmpty = (s: string) => s.trim().length > 0;

function checkLanguage(f: z.infer<typeof languageFact>): Checked {
  for (const t of f.accepted) {
    if (!nonEmpty(t.test)) return invalid;
    if (t.overall !== null && !(t.overall >= 0)) return invalid;
    if (t.sections.some((s) => !nonEmpty(s.name) || !(s.minimum >= 0)))
      return invalid;
  }
  return {
    ok: true,
    value: compact({
      cefr: f.cefr,
      accepted:
        f.accepted.length > 0
          ? f.accepted.map((t) =>
              compact({
                test: t.test.trim(),
                overall: t.overall,
                level: t.level,
                sections:
                  t.sections.length > 0
                    ? Object.fromEntries(
                        t.sections.map((s) => [s.name.trim(), s.minimum]),
                      )
                    : null,
              }),
            )
          : null,
      listIsExhaustive: f.listIsExhaustive,
      moiAccepted: f.moiAccepted,
      submitLater: f.submitLater,
      submitLaterNote: f.submitLaterNote,
    }),
  };
}

function checkGrade(f: z.infer<typeof gradeFact>): Checked {
  const g = f.worstAllowedGermanGrade;
  // A number outside the German scale is a misread, and a wrong grade limit is the most harmful
  // mistake the engine can make (a false "Not met"), so the fact goes.
  if (g !== null && !(g >= 1 && g <= 4)) return invalid;
  if (!nonEmpty(f.asWritten)) return invalid;
  return {
    ok: true,
    value: compact({
      asWritten: f.asWritten.trim(),
      worstAllowedGermanGrade: g,
    }),
  };
}

function checkDegreeField(f: z.infer<typeof degreeFieldFact>): Checked {
  if (f.fieldsAsWritten.filter(nonEmpty).length === 0) return invalid;
  if (f.acceptedFields.some((name) => !FIELD_NAMES.includes(name)))
    return invalid;
  return {
    ok: true,
    value: {
      fieldsAsWritten: f.fieldsAsWritten.map((s) => s.trim()).filter(nonEmpty),
      acceptedFields: [...new Set(f.acceptedFields)],
      // The matching engine reads acceptedFields and boardDecides only. An open list (not
      // exhaustive) must be treated like "the board decides" when it is applied (GM-34): a degree
      // that is not named may still qualify, so it is never a "Not met".
      listIsExhaustive: f.listIsExhaustive,
      boardDecides: f.boardDecides,
    },
  };
}

function checkEcts(f: z.infer<typeof ectsFact>): Checked {
  const ok = (n: number) => Number.isInteger(n) && n >= 30 && n <= 360;
  if (!ok(f.minimumEcts)) return invalid;
  if (f.usualEcts !== null && (!ok(f.usualEcts) || f.usualEcts < f.minimumEcts))
    return invalid;
  return {
    ok: true,
    value: compact({
      kind: 'ects',
      minimumEcts: f.minimumEcts,
      usualEcts: f.usualEcts,
    }),
  };
}

function checkDocument(f: z.infer<typeof documentFact>): Checked {
  if (!nonEmpty(f.nameAsWritten) || !nonEmpty(f.description)) return invalid;
  // "Optional" and "not required" contradict each other: a page that says an item is not needed
  // gives status "no", and there is nothing left to be optional about.
  if (f.status === 'no' && f.optional) return invalid;
  return {
    ok: true,
    value: {
      kind: f.kind,
      nameAsWritten: f.nameAsWritten.trim(),
      description: f.description.trim(),
      optional: f.optional,
    },
  };
}

// A plain address, nothing around it. Deliberately simple: the real check is the next one.
const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i;

function checkAdmissionsContact(
  f: z.infer<typeof admissionsContactFact>,
): Checked {
  const email = f.email.trim().replace(/^mailto:/i, '');
  if (!EMAIL.test(email)) return invalid;
  // The address must be inside the quote, and the quote is checked against the page text later
  // (quote-check.ts), so together: the address is really on the page. Never a guessed address.
  if (!f.quote.toLowerCase().includes(email.toLowerCase())) return invalid;
  return {
    ok: true,
    value: compact({
      email: email.toLowerCase(),
      officeAsWritten: f.officeAsWritten?.trim() || null,
    }),
  };
}

// Checks the value of one fact of the given topic. The quote and page are checked elsewhere
// (quote-check.ts), because that needs the stored page text.
export function checkFactValue(
  topic: Topic,
  fact: Answer[Topic][number],
): Checked {
  switch (topic) {
    case 'english':
    case 'german':
      return checkLanguage(fact as z.infer<typeof languageFact>);
    case 'grade':
      return checkGrade(fact as z.infer<typeof gradeFact>);
    case 'gre':
      return {
        ok: true,
        value: { strength: (fact as z.infer<typeof greFact>).strength },
      };
    case 'degree_field':
      return checkDegreeField(fact as z.infer<typeof degreeFieldFact>);
    case 'ects':
      return checkEcts(fact as z.infer<typeof ectsFact>);
    case 'application_route': {
      const f = fact as z.infer<typeof routeFact>;
      return { ok: true, value: { route: f.route, vpd: f.vpd } };
    }
    case 'document':
      return checkDocument(fact as z.infer<typeof documentFact>);
    case 'admissions_contact':
      return checkAdmissionsContact(
        fact as z.infer<typeof admissionsContactFact>,
      );
  }
}
