import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { Intake } from '../../generated/prisma/client';

// Teaching languages we have data for. Extend this list when the data needs more.
export const LANGUAGES = ['English', 'German'] as const;

// The rules for GET /programs?... Every query parameter is checked here, before the
// controller runs. Unknown parameters are rejected by the global ValidationPipe
// (forbidNonWhitelisted), so a typo like ?lang=English gives a 400 and not silent nothing.
export class ListProgramsQuery {
  // DAAD "area of study", for example "Computer Science". Case does not matter.
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  field?: string;

  @IsOptional()
  @IsIn(LANGUAGES, {
    message: `language must be one of: ${LANGUAGES.join(', ')}`,
  })
  language?: (typeof LANGUAGES)[number];

  @IsOptional()
  @IsEnum(Intake)
  intake?: Intake;

  // Query strings are always text, so @Type turns "2" into the number 2 before validating.
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;
}
