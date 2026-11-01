import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ProfileBody } from '../profile/dto/profile.body';
import { MatchingService } from './matching.service';

// Thin on purpose. The body is the profile, checked by the same rules as POST /profile/validate,
// so a profile that reaches the service is complete and valid. POST because the input is a
// body, but nothing is created, so we answer 200 and not 201.
@Controller('matching')
export class MatchingController {
  constructor(private readonly matching: MatchingService) {}

  @Post()
  @HttpCode(200)
  match(@Body() body: ProfileBody) {
    return this.matching.match(body);
  }
}
