import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import type { AuthUser } from './auth.guard';
import { AuthGuard } from './auth.guard';
import { AuthService, LoggedIn } from './auth.service';
import { CurrentUser } from './current-user.decorator';
import {
  ChangePasswordBody,
  ChangeUsernameBody,
  DeleteAccountBody,
  NewRecoveryCodeBody,
  ResetPasswordBody,
} from './dto/account.body';
import { GoogleBody, GoogleCompleteBody } from './dto/google.body';
import { LoginBody } from './dto/login.body';
import { RegisterBody } from './dto/register.body';
import { RateLimit } from './rate-limit';

// The refresh token's cookie (GM-41):
// - httpOnly: JavaScript in the page can't read it, so an injected script can't steal it.
// - sameSite strict: the browser sends it only on requests started from our own site.
// - path /auth: sent only to the auth routes, not with every program-list request.
// - secure in production: only over HTTPS. Off locally because dev runs on plain http.
const REFRESH_COOKIE = 'ga_refresh';

@Controller('auth')
export class AuthController {
  private readonly cookieBase: CookieOptions;

  constructor(
    private readonly auth: AuthService,
    config: ConfigService,
  ) {
    this.cookieBase = {
      httpOnly: true,
      sameSite: 'strict',
      secure: config.getOrThrow<string>('NODE_ENV') === 'production',
      path: '/auth',
    };
  }

  // ThrottlerGuard + @RateLimit: see rate-limit.ts. The guard runs before the body is even read by
  // the controller, so a blocked client never costs us a password hash.
  @Post('register')
  @UseGuards(ThrottlerGuard)
  @RateLimit('register')
  async register(
    @Body() body: RegisterBody,
    @Res({ passthrough: true }) res: Response,
  ) {
    const registered = await this.auth.register(body.username, body.password);
    // The recovery code is in this one answer and nowhere else, ever again (only its hash is kept).
    return {
      ...this.finish(res, registered),
      recoveryCode: registered.recoveryCode,
    };
  }

  @Post('login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @RateLimit('login')
  async login(
    @Body() body: LoginBody,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.finish(
      res,
      await this.auth.login(body.username, body.password),
    );
  }

  // 200 with { accessToken, user } for a known Google account, or { needsUsername, signupTicket }.
  @Post('google')
  @HttpCode(200)
  async google(
    @Body() body: GoogleBody,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.google(body.credential);
    if (result.needsUsername) return result;
    return { needsUsername: false, ...this.finish(res, result) };
  }

  @Post('google/complete')
  async completeGoogle(
    @Body() body: GoogleCompleteBody,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.finish(
      res,
      await this.auth.completeGoogle(body.signupTicket, body.username),
    );
  }

  // Called by the web app on start (to stay logged in after a reload) and when a token expired.
  // Also rotates the refresh token (GM-57): the cookie is replaced on every call.
  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { rotated, ...body } = await this.auth.refresh(
      readRefreshCookie(req),
    );
    if (rotated)
      this.setRefreshCookie(res, rotated.refreshToken, rotated.expiresAt);
    return body;
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(readRefreshCookie(req));
    res.clearCookie(REFRESH_COOKIE, this.cookieBase); // same path, or the browser keeps it
  }

  // GM-57. No login needed (you forgot the password); the recovery code is the proof.
  @Post('reset-password')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @RateLimit('reset')
  resetPassword(@Body() body: ResetPasswordBody) {
    return this.auth.resetPassword(
      body.username,
      body.recoveryCode,
      body.newPassword,
    );
  }

  // GM-57. The routes below need a login. The ones that check your password also get a per-account
  // limit; AuthGuard must come first in the list so the limiter knows who is asking.
  @Post('recovery-code')
  @HttpCode(200)
  @UseGuards(AuthGuard, ThrottlerGuard)
  @RateLimit('sensitive')
  newRecoveryCode(
    @CurrentUser() user: AuthUser,
    @Body() body: NewRecoveryCodeBody,
  ) {
    return this.auth.newRecoveryCode(user.id, body.password);
  }

  @Post('change-password')
  @HttpCode(204)
  @UseGuards(AuthGuard, ThrottlerGuard)
  @RateLimit('sensitive')
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() body: ChangePasswordBody,
    @Req() req: Request,
  ) {
    await this.auth.changePassword(
      user.id,
      body.currentPassword,
      body.newPassword,
      readRefreshCookie(req),
    );
  }

  @Post('change-username')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  changeUsername(
    @CurrentUser() user: AuthUser,
    @Body() body: ChangeUsernameBody,
  ) {
    return this.auth.changeUsername(user.id, body.username);
  }

  @Post('logout-all')
  @HttpCode(204)
  @UseGuards(AuthGuard)
  async logoutAll(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.logoutAll(user.id);
    res.clearCookie(REFRESH_COOKIE, this.cookieBase);
  }

  @Post('delete-account')
  @HttpCode(204)
  @UseGuards(AuthGuard, ThrottlerGuard)
  @RateLimit('sensitive')
  async deleteAccount(
    @CurrentUser() user: AuthUser,
    @Body() body: DeleteAccountBody,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.deleteAccount(user.id, body.confirmUsername, body.password);
    res.clearCookie(REFRESH_COOKIE, this.cookieBase);
  }

  // GM-57. For the account page: who you are and which options apply (password? recovery code?).
  @Get('account')
  @UseGuards(AuthGuard)
  account(@CurrentUser() user: AuthUser) {
    return this.auth.account(user.id);
  }

  // The protected route: proves the guard works. Later tickets guard their own routes the same way.
  @Get('me')
  @UseGuards(AuthGuard)
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  // Sets the cookie and keeps the refresh token OUT of the JSON body: the page never sees it.
  private finish(res: Response, login: LoggedIn) {
    this.setRefreshCookie(res, login.refreshToken, login.expiresAt);
    return { accessToken: login.accessToken, user: login.user };
  }

  private setRefreshCookie(res: Response, token: string, expiresAt: Date) {
    res.cookie(REFRESH_COOKIE, token, {
      ...this.cookieBase,
      expires: expiresAt,
    });
  }
}

// cookie-parser fills req.cookies; anything that isn't a plain string counts as "no cookie".
function readRefreshCookie(req: Request): string | undefined {
  const value: unknown = (req.cookies as Record<string, unknown> | undefined)?.[
    REFRESH_COOKIE
  ];
  return typeof value === 'string' && value ? value : undefined;
}
