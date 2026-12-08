// Readings of DAAD's "Academic admission requirements" text (GM-28e). The parser cannot read grade
// limits, GRE rules, degree fields, credits or admission tests from free text, so a person (Claude
// Code, by hand) reads each text once and writes what it says into a reading file. This file checks
// a reading and turns it into requirement rows. Pure functions, except `loadReadings`, which only
// reads files.
//
// A reading is an INPUT to the sync, never a database edit: the sync rebuilds a program's rows
// whenever its page changes, so the reading is applied again on every sync. It is tied to the
// admission text by a hash. When DAAD changes the text, the reading is stale and is NOT applied:
// the program falls back to the parser's own rows (a "mentioned on the page" row) until someone
// reads the new text.
//
// Trust rules:
//  - every fact has a quote found letter for letter in the admission text;
//  - a number in a value (grade, credits) must appear in its own quote, so a misread number is
//    caught by code, not by attention;
//  - a reading that breaks a rule is not applied at all (all or nothing per program).
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { CS_SPECIALTIES, ENGINEERING_AREAS } from '../programs/taxonomy';
import { MAX_QUOTE, ParsedProgram, ParsedRequirement } from './daad.parser';

export const MIN_QUOTE = 15;

// Shorthands for a broad name: "a degree in computer science" accepts every CS specialty, so a
// Software Engineering student is not failed on it. Expanded by code, so the reading stays short.
export const ALL_CS = '@cs';
export const ALL_ENGINEERING = '@engineering';
const FIELD_NAMES: readonly string[] = [
  ...CS_SPECIALTIES,
  ...ENGINEERING_AREAS,
];

const quote = z.string();

const ReadingSchema = z
  .object({
    daadRef: z.number().int().positive(),
    // sha256 of the admission text as the parser gives it (`admissionText`).
    admissionTextHash: z.string().regex(/^[0-9a-f]{64}$/),
    readBy: z.string().min(1),
    readAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    // null in a topic = the text does not mention it.
    grade: z
      .object({
        status: z.enum(['yes', 'unknown']),
        quote,
        asWritten: z.string().min(1),
        // Only a number on the GERMAN scale (1.0 best, 4.0 pass). When the text allows a worse grade
        // under a condition (an interview, a test), the worst grade that can still get in.
        worstAllowedGermanGrade: z.number().nullable(),
      })
      .strict()
      .nullable(),
    gre: z
      .object({
        // yes = required for an Egyptian applicant; no = recommended, optional or "not required";
        // unknown = a condition we cannot settle for Egypt.
        status: z.enum(['yes', 'no', 'unknown']),
        quote,
        strength: z.enum(['required', 'recommended', 'optional']).nullable(),
      })
      .strict()
      .nullable(),
    degreeField: z
      .object({
        quote,
        fieldsAsWritten: z.array(z.string().min(1)).min(1),
        // Names from the profile's field list, or the shorthands @cs and @engineering.
        acceptedFields: z.array(z.string()),
        // false for "or related", "e.g.", "similar", "comparable": other degrees may qualify.
        listIsExhaustive: z.boolean(),
        // true when the text says a board or committee decides about other degrees.
        boardDecides: z.boolean(),
      })
      .strict()
      .nullable(),
    ects: z
      .object({
        quote,
        minimumEcts: z.number(),
        usualEcts: z.number().nullable(),
      })
      .strict()
      .nullable(),
    // A test or an interview before acceptance. Several are possible (a test, then an interview).
    admissionTests: z.array(
      z
        .object({
          // yes = it takes place; unknown = "may be invited", "possibly".
          status: z.enum(['yes', 'unknown']),
          quote,
          kind: z.enum(['aptitude', 'interview', 'entrance_exam']),
          mode: z.enum(['online', 'on_site']).nullable(),
          dateNote: z.string().nullable(),
        })
        .strict(),
    ),
    note: z.string().nullable(),
  })
  .strict();

export type Reading = z.infer<typeof ReadingSchema>;
export type ReadingIndex = Map<number, Reading>;

export const hashAdmissionText = (text: string) =>
  createHash('sha256').update(text).digest('hex');

// Every number in a text: "2,5" and "2.5" are both 2.5, "1,000" is not read as a number we need.
function numbersIn(text: string): number[] {
  return [...text.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) =>
    Number(m[0].replace(',', '.')),
  );
}

// Expands @cs and @engineering. Unknown names are kept, so the check can name them.
export function expandFields(names: string[]): string[] {
  return [
    ...new Set(
      names.flatMap((n) =>
        n === ALL_CS
          ? CS_SPECIALTIES
          : n === ALL_ENGINEERING
            ? [...ENGINEERING_AREAS]
            : [n],
      ),
    ),
  ];
}

// The rules a reading must keep, given the admission text it was read from. An empty list means it
// may be applied.
export function checkReading(
  reading: Reading,
  admissionText: string,
): string[] {
  const errors: string[] = [];
  const checkQuote = (what: string, q: string) => {
    if (q.length < MIN_QUOTE) errors.push(`${what}: quote too short`);
    else if (q.length > MAX_QUOTE)
      errors.push(`${what}: quote longer than ${MAX_QUOTE}`);
    else if (!admissionText.includes(q))
      errors.push(`${what}: quote not found in the admission text`);
  };
  const inQuote = (what: string, n: number, q: string) => {
    if (!numbersIn(q).includes(n))
      errors.push(`${what}: ${n} does not appear in its quote`);
  };

  const { grade, gre, degreeField, ects, admissionTests } = reading;
  if (grade) {
    checkQuote('grade', grade.quote);
    const g = grade.worstAllowedGermanGrade;
    if (g !== null) {
      if (!(g >= 1 && g <= 4)) errors.push(`grade: ${g} is not a German grade`);
      if (grade.status !== 'yes')
        errors.push('grade: a number needs status yes');
      inQuote('grade', g, grade.quote);
    }
  }
  if (gre) {
    checkQuote('gre', gre.quote);
    if (gre.status === 'yes' && gre.strength !== 'required')
      errors.push('gre: status yes needs strength required');
    if (gre.strength === 'required' && gre.status === 'no')
      errors.push('gre: a required GRE cannot be status no');
    if (
      gre.strength !== null &&
      gre.strength !== 'required' &&
      gre.status !== 'no'
    )
      errors.push(`gre: a ${gre.strength} GRE is status no`);
  }
  if (degreeField) {
    checkQuote('degree field', degreeField.quote);
    for (const name of expandFields(degreeField.acceptedFields)) {
      if (!FIELD_NAMES.includes(name))
        errors.push(`degree field: "${name}" is not a field name`);
    }
  }
  if (ects) {
    checkQuote('ects', ects.quote);
    const ok = (n: number) => Number.isInteger(n) && n >= 30 && n <= 360;
    if (!ok(ects.minimumEcts))
      errors.push(`ects: ${ects.minimumEcts} is not a credit total`);
    inQuote('ects', ects.minimumEcts, ects.quote);
    if (ects.usualEcts !== null) {
      if (!ok(ects.usualEcts) || ects.usualEcts < ects.minimumEcts)
        errors.push(`ects: usual ${ects.usualEcts} is not above the minimum`);
      inQuote('ects', ects.usualEcts, ects.quote);
    }
  }
  admissionTests.forEach((t, i) =>
    checkQuote(`admission test ${i + 1}`, t.quote),
  );
  return errors;
}

// ---- turning a reading into rows ------------------------------------------------------------------

// The rows a reading speaks for. The parser's own rows of these types are replaced; the language rows
// are left alone.
const READ_TYPES: ReadonlyArray<ParsedRequirement['type']> = [
  'gpa',
  'gre',
  'academic_background',
  'admission_test',
];

function rowsOf(reading: Reading, parsed: ParsedProgram): ParsedRequirement[] {
  const rows: ParsedRequirement[] = [];
  const { grade, gre, degreeField, ects, admissionTests } = reading;

  if (degreeField) {
    const accepted = expandFields(degreeField.acceptedFields);
    rows.push(
      accepted.length > 0
        ? {
            type: 'academic_background',
            status: 'yes',
            isCheckable: true,
            value: {
              fieldsAsWritten: degreeField.fieldsAsWritten,
              acceptedFields: accepted,
              listIsExhaustive: degreeField.listIsExhaustive,
              // An open list means a degree that is not named may still count: never a "Not met".
              boardDecides:
                degreeField.boardDecides || !degreeField.listIsExhaustive,
            },
            quote: degreeField.quote,
          }
        : {
            type: 'academic_background',
            status: 'yes',
            isCheckable: false,
            value: { fieldsAsWritten: degreeField.fieldsAsWritten },
            quote: degreeField.quote,
          },
    );
  } else {
    // No field named ("a Bachelor's degree"): the parser's row stays, "check manually". Never `no`,
    // because the DAAD summary is too short to say "any field is fine".
    rows.push(
      ...parsed.requirements.filter((r) => r.type === 'academic_background'),
    );
  }

  if (ects) {
    rows.push({
      type: 'academic_background',
      status: 'yes',
      isCheckable: false,
      value: {
        kind: 'ects',
        minimumEcts: ects.minimumEcts,
        ...(ects.usualEcts !== null && { usualEcts: ects.usualEcts }),
      },
      quote: ects.quote,
    });
  }

  if (grade) {
    const g = grade.worstAllowedGermanGrade;
    rows.push(
      grade.status === 'unknown'
        ? {
            type: 'gpa',
            status: 'unknown',
            isCheckable: false,
            value: { mentionedOnPage: true, asWritten: grade.asWritten },
            quote: grade.quote,
          }
        : {
            type: 'gpa',
            status: 'yes',
            isCheckable: g !== null,
            value:
              g !== null
                ? { worstAllowedGermanGrade: g, asWritten: grade.asWritten }
                : { asWritten: grade.asWritten },
            quote: grade.quote,
          },
    );
  }

  if (gre) {
    rows.push({
      type: 'gre',
      status: gre.status,
      isCheckable: gre.status === 'yes',
      value:
        gre.status === 'unknown'
          ? { mentionedOnPage: true }
          : gre.strength
            ? { strength: gre.strength }
            : undefined,
      quote: gre.quote,
    });
  }

  for (const t of admissionTests) {
    rows.push({
      type: 'admission_test',
      status: t.status,
      isCheckable: false,
      value:
        t.status === 'yes'
          ? { kind: t.kind, mode: t.mode, date: null, dateNote: t.dateNote }
          : { kind: t.kind, mentionedOnPage: true },
      quote: t.quote,
    });
  }
  return rows;
}

export type ReadingState = 'none' | 'applied' | 'stale' | 'invalid';

// The program with its reading applied, and what happened. Only 'applied' changes anything.
export function applyReading(
  parsed: ParsedProgram,
  reading: Reading | undefined,
): { parsed: ParsedProgram; state: ReadingState; errors: string[] } {
  if (!reading) return { parsed, state: 'none', errors: [] };
  const text = parsed.admissionText;
  if (text === null || hashAdmissionText(text) !== reading.admissionTextHash) {
    return {
      parsed,
      state: 'stale',
      errors: ['the admission text changed since it was read'],
    };
  }
  const errors = checkReading(reading, text);
  if (errors.length > 0) return { parsed, state: 'invalid', errors };
  return {
    parsed: {
      ...parsed,
      requirements: [
        ...parsed.requirements.filter((r) => !READ_TYPES.includes(r.type)),
        ...rowsOf(reading, parsed),
      ],
    },
    state: 'applied',
    errors: [],
  };
}

// ---- files ---------------------------------------------------------------------------------------

// Reads every `batch-*.json` in the folder (each an array of readings). A file that does not fit the
// schema, or a program read twice, stops everything: the caller must not run on half a list.
export function loadReadings(dir: string): ReadingIndex {
  const index: ReadingIndex = new Map();
  if (!existsSync(dir)) return index;
  const files = readdirSync(dir)
    .filter((f) => /^batch-.*\.json$/.test(f))
    .sort();
  for (const file of files) {
    const data: unknown = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    const parsed = z.array(ReadingSchema).safeParse(data);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new Error(
        `${file}: not a valid reading file (${issue.path.join('.')}: ${issue.message})`,
      );
    }
    for (const reading of parsed.data) {
      if (index.has(reading.daadRef))
        throw new Error(`${file}: ${reading.daadRef} is read twice`);
      index.set(reading.daadRef, reading);
    }
  }
  return index;
}
