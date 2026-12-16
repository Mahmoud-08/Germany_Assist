import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
} from 'class-validator';
import { BuildChecklistBody } from '../../checklist/dto/build-checklist.body';
import { getContent } from '../../content/content.loader';
import { Intake } from '../../generated/prisma/client';

// Same keys the progress routes accept: the content file's steps.
const stepKeys = (): string[] => getContent().steps.map((s) => s.key);

// The rules for POST /timeline: everything the checklist needs, plus the intake the student
// targets (the deadline row depends on it) and the steps already done.
export class BuildTimelineBody extends BuildChecklistBody {
  @IsIn(Object.values(Intake), {
    message: `targetIntake must be one of: ${Object.values(Intake).join(', ')}`,
  })
  targetIntake!: Intake;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsIn(stepKeys(), {
    each: true,
    message: 'doneStepKeys must be step keys from the checklist content',
  })
  doneStepKeys?: string[];
}
