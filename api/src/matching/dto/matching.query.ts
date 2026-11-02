import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { Eligibility } from '../matching.types';

export const ELIGIBILITY_STATUSES = [
  'eligible',
  'partially_eligible',
  'not_eligible',
] as const satisfies readonly Eligibility[];

// Paging for POST /matching?... (GM-28b). With 700+ programs the full answer is about 2 MB, so the
// answer is cut into pages per group. The profile stays in the body; these are query parameters,
// checked by the global ValidationPipe like the program list (a typo gives a 400, not silence).
//   no status:   every group returns its first page
//   with status: only that group, the requested page
export class MatchingQuery {
  @IsOptional()
  @IsIn(ELIGIBILITY_STATUSES, {
    message: `status must be one of: ${ELIGIBILITY_STATUSES.join(', ')}`,
  })
  status?: Eligibility;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 20;
}
