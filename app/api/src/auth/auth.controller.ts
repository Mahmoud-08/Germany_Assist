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
import type { CookieOptions, Request, Response } from 'express';
import type { AuthUser } from './auth.guard';
import { AuthGuard } from './auth.guard';
import { AuthService, LoggedIn } from './auth.service';
import { CurrentUser } from './current-user.decorator';
import { GoogleBody, GoogleCompleteBody } from './dto/google.body';
import { LoginBody } from './dto/login.body';
import { RegisterBody } from './dto/register.body';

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

  @Post('register')
  async register(
    @Body() body: RegisterBody,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.finish(
      res,
      await this.auth.register(body.username, body.password),
    );
  }

  @Post('login')
  @HttpCode(200)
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
  @Post('refresh')
  @HttpCode(200)
  refresh(@Req() req: Request) {
    return this.auth.refresh(readRefreshCookie(req));
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(readRefreshCookie(req));
    res.clearCookie(REFRESH_COOKIE, this.cookieBase); // same path, or the browser keeps it
  }

  // The protected route: proves the guard works. Later tickets guard their own routes the same way.
  @Get('me')
  @UseGuards(AuthGuard)
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  // Sets the cookie and keeps the refresh token OUT of the JSON body: the page never sees it.
  private finish(res: Response, login: LoggedIn) {
    res.cookie(REFRESH_COOKIE, login.refreshToken, {
      ...this.cookieBase,
      expires: login.expiresAt,
    });
    return { accessToken: login.accessToken, user: login.user };
  }
}

// cookie-parser fills req.cookies; anything that isn't a plain string counts as "no cookie".
function readRefreshCookie(req: Request): string | undefined {
  const value: unknown = (req.cookies as Record<string, unknown> | undefined)?.[
    REFRESH_COOKIE
  ];
  return typeof value === 'string' && value ? value : undefined;
}
