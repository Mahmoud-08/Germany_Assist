import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { getContent } from '../content/content.loader';
import { OTHER_UNIVERSITY } from '../content/content.schema';
import { ProfileBody } from './dto/profile.body';
import { DEGREES, FIELDS } from './profile.rules';

// Thin on purpose. The global ValidationPipe does the checking before this runs, so getting
// here means the profile is valid. Nothing is stored: there are no accounts yet.
@Controller('profile')
export class ProfileController {
  // The answers the form may offer for the two fixed lists, so the form never keeps its own copy.
  // Universities: names only. The anabin status stays in the backend (decided in GM-23b).
  @Get('options')
  options() {
    const universities = getContent().universities.map((u) => ({
      key: u.key,
      name: u.name,
      name_ar: u.name_ar,
    }));
    return {
      degrees: DEGREES,
      fields: FIELDS,
      universities,
      otherUniversity: OTHER_UNIVERSITY,
    };
  }

  @Post('validate')
  @HttpCode(200)
  validate(@Body() body: ProfileBody) {
    return body;
  }
}
