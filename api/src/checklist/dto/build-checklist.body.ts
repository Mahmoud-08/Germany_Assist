import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
  IsUUID,
  ValidateNested,
} from 'class-validator';

import { universityKeys } from '../../profile/profile.rules';

export const UNIVERSITY_KINDS = ['public', 'private'] as const;

// What the student told us about themselves. Leave a field out when you do not know it:
// the checklist then marks the steps that depend on it as "conditional".
export class ChecklistProfileBody {
  @IsOptional()
  @IsIn(UNIVERSITY_KINDS, {
    message: `universityKind must be one of: ${UNIVERSITY_KINDS.join(', ')}`,
  })
  universityKind?: (typeof UNIVERSITY_KINDS)[number];

  // The key the student picked in the profile (a listed university or 'other'). The service
  // turns it into the anabin rating; the rating itself is never sent by the client.
  @IsOptional()
  @IsIn(universityKeys(), {
    message: 'university must be one of the listed universities or other',
  })
  university?: string;
}

// The rules for POST /checklist. The shortlist is sent as program ids for now; it moves to
// the database once profiles exist (GM-22).
export class BuildChecklistBody {
  // Without @Type the nested object would stay a plain object and its rules would not run.
  @IsOptional()
  @ValidateNested()
  @Type(() => ChecklistProfileBody)
  profile: ChecklistProfileBody = new ChecklistProfileBody();

  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  programIds!: string[];
}
