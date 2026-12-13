import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { GoogleVerifier } from './google-verifier';
import { buildThrottlers, DEFAULT_LIMITS } from './rate-limit';
import { RolesGuard } from './roles.guard';
import { SessionCleanupService } from './session-cleanup.service';

// GM-41. The secret comes from .env through ConfigService (validated at startup). HS256 is pinned
// for signing AND checking, so a token claiming another algorithm (or "none") is refused.
// Exports the guard and JwtModule so a later module can import AuthModule and use @UseGuards(AuthGuard).
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        signOptions: { algorithm: 'HS256' },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
    // GM-57. Rate limits, tunable from .env (defaults in rate-limit.ts). In-memory counters.
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const n = (key: string, fallback: number) =>
          config.get<number>(key) ?? fallback;
        const reset = n('RATE_LIMIT_RESET', DEFAULT_LIMITS.resetPerUser);
        const throttlers = buildThrottlers({
          loginPerUser: n('RATE_LIMIT_LOGIN_USER', DEFAULT_LIMITS.loginPerUser),
          loginPerIp: n('RATE_LIMIT_LOGIN_IP', DEFAULT_LIMITS.loginPerIp),
          registerPerIp: n(
            'RATE_LIMIT_REGISTER_IP',
            DEFAULT_LIMITS.registerPerIp,
          ),
          resetPerUser: reset,
          resetPerIp: reset,
          sensitivePerUser: n(
            'RATE_LIMIT_SENSITIVE',
            DEFAULT_LIMITS.sensitivePerUser,
          ),
        });
        // The web app shows this text as it is.
        return {
          throttlers,
          errorMessage:
            'Too many attempts. Please wait a few minutes and try again.',
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthGuard,
    RolesGuard,
    GoogleVerifier,
    SessionCleanupService,
  ],
  exports: [AuthGuard, RolesGuard, JwtModule],
})
export class AuthModule {}
