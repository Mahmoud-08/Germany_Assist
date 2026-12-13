import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { GoogleVerifier } from './google-verifier';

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
  ],
  controllers: [AuthController],
  providers: [AuthService, AuthGuard, GoogleVerifier],
  exports: [AuthGuard, JwtModule],
})
export class AuthModule {}
