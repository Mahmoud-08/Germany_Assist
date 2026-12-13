import { plainToInstance } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  Max,
  Min,
  validateSync,
  IsString,
  IsNotEmpty,
  IsOptional,
  MinLength,
} from 'class-validator';

enum Environment {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

class EnvironmentVariables {
  @IsEnum(Environment)
  NODE_ENV!: Environment;

  @IsInt()
  @Min(1)
  @Max(65535)
  PORT!: number;

  @IsString()
  @IsNotEmpty()
  WEB_ORIGIN!: string;

  @IsString()
  @IsNotEmpty()
  DATABASE_URL!: string;

  // Signs the access tokens and the Google signup tickets (GM-41). Anyone who knows it can make a
  // valid login for any user, so it is long, random, and only ever in .env.
  @IsString()
  @MinLength(32)
  JWT_ACCESS_SECRET!: string;

  // From Google Cloud (OAuth client, type "Web application"). Optional: unset or empty means
  // "Google sign-in is not set up" and the Google routes answer 503; everything else still works.
  @IsOptional()
  @IsString()
  GOOGLE_CLIENT_ID?: string;

  // GM-57. How many proxies sit between the internet and this server (0 or unset = none, the
  // socket address is the client). Needed so rate limits count the real client IP, not the proxy's.
  // Wrong number = anyone can fake their IP (too high) or everyone shares one (too low).
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  TRUST_PROXY?: number;

  // GM-57. Rate limits, all optional (defaults in auth/rate-limit.ts). The e2e tests raise them.
  @IsOptional() @IsInt() @Min(1) RATE_LIMIT_LOGIN_USER?: number;
  @IsOptional() @IsInt() @Min(1) RATE_LIMIT_LOGIN_IP?: number;
  @IsOptional() @IsInt() @Min(1) RATE_LIMIT_REGISTER_IP?: number;
  @IsOptional() @IsInt() @Min(1) RATE_LIMIT_RESET?: number;
  @IsOptional() @IsInt() @Min(1) RATE_LIMIT_SENSITIVE?: number;
}

export function validate(config: Record<string, unknown>) {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validated);

  if (errors.length > 0) {
    throw new Error(errors.toString());
  }

  // GM-57. The refresh cookie is "Secure" in production, so the browser only accepts it from an
  // https site. A plain-http WEB_ORIGIN in production would mean nobody could stay logged in.
  if (
    validated.NODE_ENV === Environment.Production &&
    !validated.WEB_ORIGIN.startsWith('https://')
  ) {
    throw new Error(
      'WEB_ORIGIN must start with https:// when NODE_ENV=production',
    );
  }

  return validated;
}
