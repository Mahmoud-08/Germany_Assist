import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';

// The one username rule (GM-41), used by register and by "choose a username" after Google.
// Trimmed and lowercased BEFORE the check, so " Mahmoud " is stored as "mahmoud" and "Mahmoud"
// and "mahmoud" can never be two accounts.
export const USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/;

export const normalizeUsername = (value: unknown) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export function IsUsername() {
  return applyDecorators(
    Transform(({ value }) => normalizeUsername(value)),
    IsString({ message: 'username is required' }),
    Matches(USERNAME_PATTERN, {
      message:
        'Username must be 3 to 30 characters: letters, digits and _ only',
    }),
  );
}
