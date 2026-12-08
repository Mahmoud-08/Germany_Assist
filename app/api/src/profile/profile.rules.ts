// The facts behind the profile rules, as plain data and plain functions. The DTO (class-
// validator decorators) only calls these, so GM-25 matching can reuse the same numbers.
// Ranges below are the official scales as we understand them: verify against each test's
// own site before trusting them for matching.

import {
  CATEGORY_CS,
  CATEGORY_ENGINEERING,
  CS_SPECIALTIES,
  ENGINEERING_AREAS,
  SPECIALTY_OTHER,
} from '../programs/taxonomy';
import { getContent } from '../content/content.loader';
import { OTHER_UNIVERSITY } from '../content/content.schema';

// What the student's bachelor's degree can be, as the exact text we store. A fixed list, so
// matching never has to compare "BSc" with "B.Sc.". Needs the owner's review.
export const DEGREES = [
  'Bachelor of Science (BSc)',
  'Bachelor of Engineering (BEng)',
  'Other bachelor degree',
] as const;

// The student's field of study has two levels, the same two levels our programs have (category,
// then specialty), so matching compares like with like. The first answer is the category; the
// second, optional one is the specialty inside it. 'Other' is the way out of the first question.
export const FIELD_TREE = [
  { category: CATEGORY_CS, fields: CS_SPECIALTIES },
  { category: CATEGORY_ENGINEERING, fields: [...ENGINEERING_AREAS] },
] as const;
export const FIELD_CATEGORIES = [
  CATEGORY_CS,
  CATEGORY_ENGINEERING,
  SPECIALTY_OTHER,
] as const;
// Every specialty a student can name (the flat list the API validates against).
export const FIELDS = [...CS_SPECIALTIES, ...ENGINEERING_AREAS] as const;

// A specialty must belong to the chosen category; 'Other' has none. null means fine.
export function checkFieldInCategory(
  category: string,
  field: string,
): string | null {
  if (category === SPECIALTY_OTHER) {
    return 'field must be left empty when fieldCategory is Other';
  }
  const branch = FIELD_TREE.find((b) => b.category === category);
  if (!branch) return null; // an unknown category is already reported on fieldCategory
  return (branch.fields as readonly string[]).includes(field)
    ? null
    : `field "${field}" is not a ${category} specialty; choose one of: ${branch.fields.join(', ')}`;
}

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

// How the student's grade is written. Conversion to the German grade is GM-24.
export const GRADING_SYSTEMS = ['gpa_4', 'german'] as const;
export type GradingSystem = (typeof GRADING_SYSTEMS)[number];

export const GPA_RANGE: Record<GradingSystem, { min: number; max: number }> = {
  gpa_4: { min: 0, max: 4 },
  german: { min: 1, max: 5 }, // 1.0 is best, 4.0 worst pass, above 4.0 fail
};

// Best possible grade (nmax) per system. The lowest passing grade (nmin) is NOT stored: Egyptian
// faculties differ (a 4.0 GPA may pass at 1.0 or 2.0) and no
// official Egypt-wide figure was found, so the student must give it (GM-24, owner decision).
export const GRADE_SCALES: Record<
  Exclude<GradingSystem, 'german'>,
  { nmax: number }
> = {
  gpa_4: { nmax: 4 },
};

export const LANGUAGES = ['english', 'german'] as const;
export type Language = (typeof LANGUAGES)[number];

// Score scale per test. `step` is the smallest allowed jump (IELTS goes 6.0, 6.5, 7.0).
// A test with no entry here has no numeric score we check: the student gives the CEFR level.
interface ScoreScale {
  min: number;
  max: number;
  step: number;
}

export const TESTS: Record<Language, Record<string, { score?: ScoreScale }>> = {
  english: {
    ielts: { score: { min: 0, max: 9, step: 0.5 } },
    toefl_ibt: { score: { min: 0, max: 120, step: 1 } },
    other: {},
  },
  german: {
    goethe: {},
    telc: {},
    testdaf: { score: { min: 3, max: 5, step: 1 } }, // TDN level
    dsh: { score: { min: 1, max: 3, step: 1 } }, // DSH-1 to DSH-3
    other: {},
  },
};

export const testNames = (language: Language) => Object.keys(TESTS[language]);

// Each function returns a message when the value is wrong and null when it is fine.

export function checkScore(
  language: Language,
  test: string,
  score: number,
): string | null {
  const scale = TESTS[language][test]?.score;
  if (!scale) {
    return `${test} has no numeric score here: give the CEFR level instead`;
  }
  const onStep =
    Math.abs(score / scale.step - Math.round(score / scale.step)) < 1e-9;
  if (score < scale.min || score > scale.max || !onStep) {
    return `${test} score must be between ${scale.min} and ${scale.max} in steps of ${scale.step}`;
  }
  return null;
}

export function checkGpa(system: GradingSystem, gpa: number): string | null {
  const { min, max } = GPA_RANGE[system];
  return gpa < min || gpa > max
    ? `gpa must be between ${min} and ${max} for ${system}`
    : null;
}

// The student's own pass mark. It must sit inside the scale and below the best grade, or the
// formula would divide by zero. 'german' has no pass mark to give (4.0 is fixed).
export function checkMinPass(
  system: GradingSystem,
  minPass: number,
): string | null {
  if (system === 'german') {
    return 'minPassGrade is not used with the german grading system';
  }
  const { min } = GPA_RANGE[system];
  const { nmax } = GRADE_SCALES[system];
  return minPass < min || minPass >= nmax
    ? `minPassGrade must be at least ${min} and below ${nmax} for ${system}`
    : null;
}

// Both dates are 'YYYY-MM-DD', so comparing them as text is the same as comparing days.
export function checkGraduationDate(
  status: 'graduated' | 'final_year',
  date: string,
  today: string,
): string | null {
  if (status === 'graduated' && date > today) {
    return 'graduationDate is in the future, but graduationStatus is graduated';
  }
  if (status === 'final_year' && date < today) {
    return 'graduationDate is in the past, but graduationStatus is final_year';
  }
  return null;
}

// The Egyptian universities the student can pick (GM-23b): the content file's keys, plus
// 'other' for a university we do not list (its anabin status is then unknown).
export const universityKeys = (): string[] => [
  ...getContent().universities.map((u) => u.key),
  OTHER_UNIVERSITY,
];
