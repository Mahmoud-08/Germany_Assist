import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Intake, UniversityType } from '../../generated/prisma/client';
import { CATEGORY_CS, CATEGORY_ENGINEERING } from '../taxonomy';

// How a program is taught, the way a student thinks about it. English only matters most
// to Egyptian applicants: no German certificate needed. "both" means German and English.
export const LANGUAGE_FILTERS = [
  'english_only',
  'german_only',
  'both',
] as const;

export const CATEGORIES = [CATEGORY_CS, CATEGORY_ENGINEERING] as const;
export const SORTS = ['name', 'university'] as const;

// A repeatable parameter (?intake=winter&intake=summer): one value arrives as text, two as
// a list, so we always wrap it into a list before validating.
const toList = ({ value }: { value: unknown }) =>
  (Array.isArray(value) ? value : [value]) as unknown[];

// The rules for GET /programs?... Every query parameter is checked here, before the
// controller runs. Unknown parameters are rejected by the global ValidationPipe
// (forbidNonWhitelisted), so a typo like ?lang=English gives a 400 and not silent nothing.
// Several values of ONE filter mean OR; different filters combine with AND.
export class ListProgramsQuery {
  // Level 1 of our topic tree.
  @IsOptional()
  @IsIn(CATEGORIES, {
    message: `category must be one of: ${CATEGORIES.join(', ')}`,
  })
  category?: (typeof CATEGORIES)[number];

  // Level 2 of the tree, repeatable. The valid values come from GET /programs/filters.
  @IsOptional()
  @Transform(toList)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  specialty?: string[];

  @IsOptional()
  @IsIn(LANGUAGE_FILTERS, {
    message: `language must be one of: ${LANGUAGE_FILTERS.join(', ')}`,
  })
  language?: (typeof LANGUAGE_FILTERS)[number];

  @IsOptional()
  @Transform(toList)
  @IsEnum(Intake, { each: true })
  intake?: Intake[];

  // University or university of applied sciences (the parameter is called "type").
  @IsOptional()
  @Transform(toList)
  @IsEnum(UniversityType, { each: true })
  type?: UniversityType[];

  // Free text, matched against the program name and the university name.
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsIn(SORTS, { message: `sort must be one of: ${SORTS.join(', ')}` })
  sort: (typeof SORTS)[number] = 'name';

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
