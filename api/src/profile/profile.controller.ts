import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ProfileBody } from './dto/profile.body';

// Thin on purpose. The global ValidationPipe does the checking before this runs, so getting
// here means the profile is valid. Nothing is stored: there are no accounts yet.
@Controller('profile')
export class ProfileController {
  @Post('validate')
  @HttpCode(200)
  validate(@Body() body: ProfileBody) {
    return body;
  }
}
