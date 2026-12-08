import type { ProfileOptions } from '../../api/client';
import type { ProfileForm } from '../../lib/profile';
import { INTAKE_OPTIONS, LANGUAGE_OPTIONS } from '../filterOptions';

// The answers the intake form offers, and the words shown for each field. Test names and
// levels mirror app/api/src/profile/profile.rules.ts; score RANGES are not copied here, because
// the API is the only judge of whether a score is valid.
export interface Option {
  value: string;
  label: string;
}

export const GRADUATION_OPTIONS: Option[] = [
  { value: 'graduated', label: 'Already graduated' },
  { value: 'final_year', label: 'In my final year' },
];

export const GRADING_OPTIONS: Option[] = [
  { value: 'gpa_4', label: 'GPA out of 4.0' },
  { value: 'german', label: 'German grade (1.0 best, 4.0 worst pass)' },
];

export const ENGLISH_TESTS: Option[] = [
  { value: 'ielts', label: 'IELTS' },
  { value: 'toefl_ibt', label: 'TOEFL iBT' },
  { value: 'other', label: 'Other' },
];

export const GERMAN_TESTS: Option[] = [
  { value: 'goethe', label: 'Goethe' },
  { value: 'telc', label: 'telc' },
  { value: 'testdaf', label: 'TestDaF' },
  { value: 'dsh', label: 'DSH' },
  { value: 'other', label: 'Other' },
];

export const CEFR_OPTIONS: Option[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map(
  (v) => ({ value: v, label: v }),
);

export const GRE_OPTIONS: Option[] = [
  { value: 'yes', label: 'Yes, I have a GRE score' },
  { value: 'no', label: 'No' },
  { value: 'unknown', label: 'Not sure yet' },
];

// Same three answers as the GRE question. Only a bachelor taught in English can get a medium-of-instruction
// (MOI) letter, which some programs accept instead of an English test.
export const MOI_OPTIONS: Option[] = [
  { value: 'yes', label: 'Yes, it was taught in English' },
  { value: 'no', label: 'No' },
  { value: 'unknown', label: 'Not sure yet' },
];

export const LABELS: Record<keyof ProfileForm, string> = {
  degree: 'Degree',
  fieldCategory: 'Field of study',
  field: 'Specialty (if you know it)',
  university: 'University',
  graduationStatus: 'Graduation',
  graduationDate: 'Graduation date',
  gradingSystem: 'Grading system',
  gpa: 'Grade',
  minPassGrade: 'Lowest passing mark on your transcript',
  englishTest: 'English test',
  englishScore: 'English score',
  englishCefr: 'English level',
  taughtInEnglish: 'Was your bachelor program taught in English?',
  germanTest: 'German test',
  germanScore: 'German score',
  germanCefr: 'German level',
  greStatus: 'GRE',
  targetIntake: 'Target intake',
  languageOfInstruction: 'Language of instruction',
};

// Turns a stored value into the words the student saw ("final_year" -> "In my final year").
export function optionLabel(key: keyof ProfileForm, value: string): string {
  const lists: Partial<Record<keyof ProfileForm, Option[]>> = {
    graduationStatus: GRADUATION_OPTIONS,
    gradingSystem: GRADING_OPTIONS,
    englishTest: ENGLISH_TESTS,
    germanTest: GERMAN_TESTS,
    englishCefr: CEFR_OPTIONS,
    taughtInEnglish: MOI_OPTIONS,
    germanCefr: CEFR_OPTIONS,
    greStatus: GRE_OPTIONS,
    targetIntake: INTAKE_OPTIONS,
    languageOfInstruction: LANGUAGE_OPTIONS,
  };
  return lists[key]?.find((o) => o.value === value)?.label ?? value;
}

// The specialties inside one category, for the second dropdown. No category (or Other) has none.
export function specialtiesOf(
  options: ProfileOptions,
  category: string,
): string[] {
  return options.fieldTree.find((b) => b.category === category)?.fields ?? [];
}

// A profile saved before the two-level field of study only has the specialty: find its category.
export function categoryOfSpecialty(
  options: ProfileOptions,
  field: string,
): string {
  return options.fieldTree.find((b) => b.fields.includes(field))?.category ?? '';
}

// University dropdown (GM-23b). The list comes from the API; the Arabic name sits beside the
// English one when anabin has it. "Other" is the way out and means: status unknown.
export function universityOptions(options: ProfileOptions): Option[] {
  return [
    ...options.universities.map((u) => ({
      value: u.key,
      label: u.name_ar ? `${u.name} — ${u.name_ar}` : u.name,
    })),
    { value: options.otherUniversity, label: 'Other / not in this list' },
  ];
}
