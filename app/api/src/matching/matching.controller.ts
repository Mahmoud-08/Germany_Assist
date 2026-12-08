import { Body, Controller, HttpCode, Post, Query } from '@nestjs/common';
import { ProfileBody } from '../profile/dto/profile.body';
import { MatchingQuery } from './dto/matching.query';
import { MatchingService } from './matching.service';

// Thin on purpose. The body is the profile, checked by the same rules as POST /profile/validate,
// so a profile that reaches the service is complete and valid. POST because the input is a
// body, but nothing is created, so we answer 200 and not 201. The query holds the paging.
@Controller('matching')
export class MatchingController {
  constructor(private readonly matching: MatchingService) {}

  @Post()
  @HttpCode(200)
  match(@Body() body: ProfileBody, @Query() query: MatchingQuery) {
    return this.matching.match(body, query);
  }
}
