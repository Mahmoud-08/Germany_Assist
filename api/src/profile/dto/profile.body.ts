import { Type } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
  registerDecorator,
} from 'class-validator';
import {
  GraduationStatus,
  Intake,
  YesNoUnknown,
} from '../../generated/prisma/client';
import { LANGUAGE_FILTERS } from '../../programs/dto/list-programs.query';
import {
  CEFR_LEVELS,
  GRADING_SYSTEMS,
  Language,
  TESTS,
  checkGpa,
  checkGraduationDate,
  checkScore,
  testNames,
} from '../profile.rules';

// A rule that needs more than the one field: it also sees the whole object, and returns a
// message (wrong) or null (fine). class-validator skips it when the field is left out
// (@IsOptional), so a missing fact is never an error, only a wrong one.
function Rule(check: (value: any, object: any) => string | null) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: 'profileRule',
      target: target.constructor,
      propertyName,
      validator: {
        validate: (value, args) => check(value, args?.object) === null,
        defaultMessage: (args) => check(args?.value, args?.object) ?? '',
      },
    });
}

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

const text = (name: string) => [
  IsString({ message: `${name} must be text` }),
  IsNotEmpty({ message: `${name} must not be empty` }),
  MaxLength(100, { message: `${name} must be at most 100 characters` }),
];
const apply =
  (...decorators: PropertyDecorator[]) =>
  (target: object, key: string) =>
    decorators.forEach((d) => d(target, key));

// The rules for POST /profile/validate: what the intake form (GM-23) collects and what
// matching (GM-25) reads. Every field is optional, because a missing fact is "unknown" and
// never a guess. A fact that IS given must be valid. Nothing is stored (no accounts yet).
export class ProfileBody {
  @IsOptional()
  @apply(...text('degree'))
  degree?: string;

  @IsOptional()
  @apply(...text('field'))
  field?: string;

  @IsOptional()
  @apply(...text('university'))
  university?: string;

  @IsOptional()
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

  @IsOptional()
  @IsIn(GRADING_SYSTEMS, {
    message: `gradingSystem must be one of: ${GRADING_SYSTEMS.join(', ')}`,
  })
  gradingSystem?: (typeof GRADING_SYSTEMS)[number];

  // Stored as entered; the range depends on gradingSystem. Conversion is GM-24.
  @IsOptional()
  @IsNumber({}, { message: 'gpa must be a number' })
  @Rule((gpa: number, p: ProfileBody) =>
    p.gradingSystem
      ? checkGpa(p.gradingSystem, gpa)
      : 'gradingSystem is required when gpa is given',
  )
  gpa?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => EnglishCertificateBody)
  english?: EnglishCertificateBody;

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
