import { GRADE_SCALES, GradingSystem } from './profile.rules';

// GM-24: the modified Bavarian formula, as plain code. Input is the grade as the student
// wrote it, output the German grade (1.0 best, 4.0 lowest pass). No AI, no database.
//
//   x = 1 + 3 * (Nmax - Nd) / (Nmax - Nmin)
//
// Nmax = best possible grade, Nmin = lowest passing grade, Nd = the student's grade.
// The formula comes from secondary sources (university pages citing the KMK rule): verify it
// against the KMK text. A German university may round differently or use its own table.

export interface ConvertInput {
  system: GradingSystem;
  grade: number;
  minPass?: number; // the pass mark on the student's transcript (required, except for german)
}

export type Conversion =
  | {
      germanGrade: number;
      nmax: number;
      nmin: number;
      // 'student' = their own pass mark, 'not_needed' = already a German grade.
      minPassSource: 'student' | 'not_needed';
    }
  // failed = the degree itself is not passed (below the pass mark, or a German grade above 4.0).
  // false = we just cannot convert yet (pass mark missing). Matching (GM-25) needs the difference.
  | { germanGrade: null; reason: string; failed: boolean };

// The KMK text says "es wird nicht gerundet": cut after one decimal. The tiny epsilon stops
// a float error (2.4999999 for 2.5) from losing a whole step.
const truncate1 = (x: number) => Math.floor(x * 10 + 1e-9) / 10;

export function convertToGermanGrade(input: ConvertInput): Conversion {
  const { system, grade, minPass } = input;

  if (system === 'german') {
    return grade > 4
      ? {
          germanGrade: null,
          reason: 'A German grade above 4.0 is a fail.',
          failed: true,
        }
      : {
          germanGrade: grade,
          nmax: 1,
          nmin: 4,
          minPassSource: 'not_needed',
        };
  }

  const scale = GRADE_SCALES[system];
  const nmin = minPass;
  if (nmin === undefined) {
    return {
      germanGrade: null,
      reason: 'The lowest passing mark is needed to convert this grade.',
      failed: false,
    };
  }
  if (nmin >= scale.nmax) {
    return {
      germanGrade: null,
      reason: 'The pass mark must be below the best grade.',
      failed: false,
    };
  }
  if (grade < nmin) {
    return {
      germanGrade: null,
      reason: `The grade is below the pass mark (${nmin}), so it cannot be converted.`,
      failed: true,
    };
  }

  const x = 1 + (3 * (scale.nmax - grade)) / (scale.nmax - nmin);
  return {
    germanGrade: truncate1(Math.min(4, Math.max(1, x))),
    nmax: scale.nmax,
    nmin,
    minPassSource: 'student',
  };
}
