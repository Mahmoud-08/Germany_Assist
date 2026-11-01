import { Type } from 'class-transformer';
import {
  IsDefined,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  GraduationStatus,
  Intake,
  YesNoUnknown,
} from '../../generated/prisma/client';
import { LANGUAGE_FILTERS } from '../../programs/dto/list-programs.query';
import {
  CEFR_LEVELS,
  DEGREES,
  FIELDS,
  FIELD_CATEGORIES,
  GRADING_SYSTEMS,
  Language,
  TESTS,
  checkFieldInCategory,
  checkGpa,
  checkGraduationDate,
  checkMinPass,
  checkScore,
  testNames,
  universityKeys,
} from '../profile.rules';
import { Rule } from './rule';

// The student must answer these: matching cannot work without them. Everything else stays
// optional, because a missing test or GRE is a normal "not yet", not a mistake.
const required = (name: string) =>
  IsDefined({ message: `${name} is required` });

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const todayIso = () => new Date().toISOString().slice(0, 10);

// What a student can tell us about one language test. Both score and CEFR are optional:
// some people only remember the level.
class LanguageCertificateBase {
  @IsOptional()
  @IsIn(CEFR_LEVELS, {
    message: `cefr must be one of: ${CEFR_LEVELS.join(', ')}`,
  })
  cefr?: (typeof CEFR_LEVELS)[number];
}

function scoreRule(language: Language) {
  return Rule((score: number, cert: { test?: string }) =>
    cert.test && cert.test in TESTS[language]
      ? checkScore(language, cert.test, score)
      : null,
  );
}

export class EnglishCertificateBody extends LanguageCertificateBase {
  @IsIn(testNames('english'), {
    message: `english test must be one of: ${testNames('english').join(', ')}`,
  })
  test!: string;

  @IsOptional()
  @IsNumber({}, { message: 'score must be a number' })
  @scoreRule('english')
  score?: number;
}

export class GermanCertificateBody extends LanguageCertificateBase {
  @IsIn(testNames('german'), {
    message: `german test must be one of: ${testNames('german').join(', ')}`,
  })
  test!: string;

  @IsOptional()
  @IsNumber({}, { message: 'score must be a number' })
  @scoreRule('german')
  score?: number;
}

export class ProfilePreferencesBody {
  @IsOptional()
  @IsIn(LANGUAGE_FILTERS, {
    message: `languageOfInstruction must be one of: ${LANGUAGE_FILTERS.join(', ')}`,
  })
  languageOfInstruction?: (typeof LANGUAGE_FILTERS)[number];
}

// The rules for POST /profile/validate: what the intake form (GM-23) collects and what
// matching (GM-25) reads. Degree, field, university, graduation status, grading system and
// grade are required; the rest is optional, because a missing fact is "unknown" and never
// a guess. A fact that IS given must be valid. Nothing is stored (no accounts yet).
export class ProfileBody {
  @required('degree')
  @IsIn(DEGREES, { message: `degree must be one of: ${DEGREES.join(', ')}` })
  degree?: (typeof DEGREES)[number];

  // Field of study, level 1: Computer Science, Engineering or Other (required).
  @required('fieldCategory')
  @IsIn(FIELD_CATEGORIES, {
    message: `fieldCategory must be one of: ${FIELD_CATEGORIES.join(', ')}`,
  })
  fieldCategory?: (typeof FIELD_CATEGORIES)[number];

  // Level 2, the specialty inside the category (optional: "I am not sure" is a valid answer). It
  // must belong to the chosen category.
  @IsOptional()
  @IsIn(FIELDS, { message: `field must be one of: ${FIELDS.join(', ')}` })
  @Rule((field: string, p: ProfileBody) =>
    // an unknown name is already reported by IsIn above, so say nothing twice
    p.fieldCategory && (FIELDS as readonly string[]).includes(field)
      ? checkFieldInCategory(p.fieldCategory, field)
      : null,
  )
  field?: (typeof FIELDS)[number];

  // A key from the universities list, or 'other'. The list is read when the request is checked,
  // so a key we removed is rejected and the student picks again.
  @required('university')
  @IsString({ message: 'university must be text' })
  @Rule((key: string) =>
    universityKeys().includes(key)
      ? null
      : 'university must be one of the listed universities or other',
  )
  university?: string;

  @required('graduationStatus')
  @IsIn(Object.values(GraduationStatus), {
    message: `graduationStatus must be one of: ${Object.values(GraduationStatus).join(', ')}`,
  })
  graduationStatus?: GraduationStatus;

  // 'YYYY-MM-DD'. Must agree with graduationStatus (see checkGraduationDate).
  @IsOptional()
  @Matches(ISO_DATE, { message: 'graduationDate must look like YYYY-MM-DD' })
  @Rule((date: string, p: ProfileBody) => {
    if (!p.graduationStatus || Number.isNaN(Date.parse(date))) return null;
    return checkGraduationDate(p.graduationStatus, date, todayIso());
  })
  graduationDate?: string;

  @required('gradingSystem')
  @IsIn(GRADING_SYSTEMS, {
    message: `gradingSystem must be one of: ${GRADING_SYSTEMS.join(', ')}`,
  })
  gradingSystem?: (typeof GRADING_SYSTEMS)[number];

  // Stored as entered; the range depends on gradingSystem. Conversion is GM-24.
  @required('gpa')
  @IsNumber({}, { message: 'gpa must be a number' })
  @Rule(
    (gpa: number, p: ProfileBody) =>
      !p.gradingSystem
        ? 'gradingSystem is required when gpa is given'
        : GRADING_SYSTEMS.includes(p.gradingSystem)
          ? checkGpa(p.gradingSystem, gpa)
          : null, // an unknown system is already reported on gradingSystem
  )
  gpa?: number;

  // The pass mark on the student's transcript, needed to convert the grade (GM-24). Required for
  // gpa_4 (faculties pass at different marks, so there is no safe default), not
  // allowed for german (4.0 is fixed, see checkMinPass).
  @ValidateIf(
    (p: ProfileBody) =>
      (!!p.gradingSystem && p.gradingSystem !== 'german') ||
      p.minPassGrade !== undefined,
  )
  @IsDefined({
    message:
      'minPassGrade is required (the lowest passing mark on your transcript)',
  })
  @IsNumber({}, { message: 'minPassGrade must be a number' })
  @Rule((minPass: number, p: ProfileBody) =>
    p.gradingSystem && GRADING_SYSTEMS.includes(p.gradingSystem)
      ? checkMinPass(p.gradingSystem, minPass)
      : null,
  )
  minPassGrade?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => EnglishCertificateBody)
  english?: EnglishCertificateBody;

  // Was the bachelor taught in English? Only then can the university issue a medium-of-instruction
  // (MOI) letter, which some programs accept instead of an English test (GM-25).
  @IsOptional()
  @IsIn(Object.values(YesNoUnknown), {
    message: `taughtInEnglish must be one of: ${Object.values(YesNoUnknown).join(', ')}`,
  })
  taughtInEnglish?: YesNoUnknown;

  @IsOptional()
  @ValidateNested()
  @Type(() => GermanCertificateBody)
  german?: GermanCertificateBody;

  @IsOptional()
  @IsIn(Object.values(YesNoUnknown), {
    message: `greStatus must be one of: ${Object.values(YesNoUnknown).join(', ')}`,
  })
  greStatus?: YesNoUnknown;

  @IsOptional()
  @IsIn(Object.values(Intake), {
    message: `targetIntake must be one of: ${Object.values(Intake).join(', ')}`,
  })
  targetIntake?: Intake;

  @IsOptional()
  @ValidateNested()
  @Type(() => ProfilePreferencesBody)
  preferences?: ProfilePreferencesBody;
}
