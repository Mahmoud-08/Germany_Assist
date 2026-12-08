import { IsDefined, IsIn, IsNumber, ValidateIf } from 'class-validator';
import { Rule } from './rule';
import { GRADING_SYSTEMS, checkGpa, checkMinPass } from '../profile.rules';

// The three answers the grade conversion needs, for POST /profile/german-grade. Separate from
// ProfileBody because the Grades screen has only these: ProfileBody asks for six answers.
export class ConvertGradeBody {
  @IsDefined({ message: 'gradingSystem is required' })
  @IsIn(GRADING_SYSTEMS, {
    message: `gradingSystem must be one of: ${GRADING_SYSTEMS.join(', ')}`,
  })
  gradingSystem?: (typeof GRADING_SYSTEMS)[number];

  @IsDefined({ message: 'gpa is required' })
  @IsNumber({}, { message: 'gpa must be a number' })
  @Rule((gpa: number, b: ConvertGradeBody) =>
    b.gradingSystem && GRADING_SYSTEMS.includes(b.gradingSystem)
      ? checkGpa(b.gradingSystem, gpa)
      : null,
  )
  gpa?: number;

  // Required for gpa_4, not allowed for german (same as ProfileBody).
  @ValidateIf(
    (b: ConvertGradeBody) =>
      (!!b.gradingSystem && b.gradingSystem !== 'german') ||
      b.minPassGrade !== undefined,
  )
  @IsDefined({
    message:
      'minPassGrade is required (the lowest passing mark on your transcript)',
  })
  @IsNumber({}, { message: 'minPassGrade must be a number' })
  @Rule((minPass: number, b: ConvertGradeBody) =>
    b.gradingSystem && GRADING_SYSTEMS.includes(b.gradingSystem)
      ? checkMinPass(b.gradingSystem, minPass)
      : null,
  )
  minPassGrade?: number;
}
