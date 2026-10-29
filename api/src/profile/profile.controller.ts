import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ProfileBody } from './dto/profile.body';
import { DEGREES, FIELDS } from './profile.rules';

// Thin on purpose. The global ValidationPipe does the checking before this runs, so getting
// here means the profile is valid. Nothing is stored: there are no accounts yet.
@Controller('profile')
export class ProfileController {
  // The answers the form may offer for the two fixed lists, so the form never keeps its own copy.
  @Get('options')
  options() {
    return { degrees: DEGREES, fields: FIELDS };
  }

  @Post('validate')
  @HttpCode(200)
  validate(@Body() body: ProfileBody) {
    return body;
  }
}
