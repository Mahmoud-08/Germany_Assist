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
}

export function validate(config: Record<string, unknown>) {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validated);

  if (errors.length > 0) {
    throw new Error(errors.toString());
  }

  return validated;
}
