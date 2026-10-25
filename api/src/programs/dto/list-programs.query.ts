import { Transform, Type } from 'class-transformer';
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

// How a program is taught, the way a student thinks about it. English only matters most
// to Egyptian applicants: no German certificate needed. "both" means German and English.
export const LANGUAGE_FILTERS = [
  'english_only',
  'german_only',
  'both',
] as const;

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
  @IsIn(LANGUAGE_FILTERS, {
    message: `language must be one of: ${LANGUAGE_FILTERS.join(', ')}`,
  })
  language?: (typeof LANGUAGE_FILTERS)[number];

  // Repeatable: ?intake=winter&intake=summer. One value arrives as text, two as a list,
  // so we always wrap it into a list before validating. Several values mean OR.
  @IsOptional()
  @Transform(
    ({ value }: { value: unknown }) =>
      (Array.isArray(value) ? value : [value]) as unknown[],
  )
  @IsEnum(Intake, { each: true })
  intake?: Intake[];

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
