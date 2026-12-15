import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Put,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, type AuthUser } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { ProfileBody } from '../profile/dto/profile.body';
import { MeService } from './me.service';

// The signed-in user's own profile and checklist (GM-42). The guard sits on the whole controller:
// no valid access token, no route. Account data can only be reached through here, and only for
// the user in the token.
@Controller('me')
@UseGuards(AuthGuard)
export class MeController {
  constructor(private readonly me: MeService) {}

  @Get('profile')
  profile(@CurrentUser() user: AuthUser) {
    return this.me.getProfile(user.id);
  }

  // ProfileBody is the same class POST /profile/validate uses, so a profile that gets stored has
  // passed exactly the same rules. A 400 here leaves the stored profile untouched.
  @Put('profile')
  saveProfile(@CurrentUser() user: AuthUser, @Body() body: ProfileBody) {
    return this.me.saveProfile(user.id, body);
  }

  @Delete('profile')
  @HttpCode(204)
  async clearProfile(@CurrentUser() user: AuthUser) {
    await this.me.clearProfile(user.id);
  }

  @Get('shortlist')
  shortlist(@CurrentUser() user: AuthUser) {
    return this.me.getShortlist(user.id);
  }

  @Put('shortlist/:programId')
  add(
    @CurrentUser() user: AuthUser,
    @Param('programId', ParseUUIDPipe) programId: string,
  ) {
    return this.me.addToShortlist(user.id, programId);
  }

  @Delete('shortlist/:programId')
  remove(
    @CurrentUser() user: AuthUser,
    @Param('programId', ParseUUIDPipe) programId: string,
  ) {
    return this.me.removeFromShortlist(user.id, programId);
  }

  @Delete('shortlist')
  clearShortlist(@CurrentUser() user: AuthUser) {
    return this.me.clearShortlist(user.id);
  }

  // GM-43: ticked checklist steps, by step key. An unknown key is a 404 on PUT; on DELETE it is
  // simply not there (nothing to remove).
  @Get('progress')
  progress(@CurrentUser() user: AuthUser) {
    return this.me.getProgress(user.id);
  }

  @Put('progress/:stepKey')
  markDone(@CurrentUser() user: AuthUser, @Param('stepKey') stepKey: string) {
    return this.me.markStepDone(user.id, stepKey);
  }

  @Delete('progress/:stepKey')
  unmark(@CurrentUser() user: AuthUser, @Param('stepKey') stepKey: string) {
    return this.me.unmarkStep(user.id, stepKey);
  }

  @Delete('progress')
  clearProgress(@CurrentUser() user: AuthUser) {
    return this.me.clearProgress(user.id);
  }
}
