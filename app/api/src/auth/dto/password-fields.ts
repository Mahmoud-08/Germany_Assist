import { applyDecorators } from '@nestjs/common';
import { IsNotEmpty, IsString, Length, MaxLength } from 'class-validator';

// GM-57. The same password rule as RegisterBody, as a decorator: used wherever a NEW password is
// chosen (reset, change). Length only, 128 is a ceiling so nobody can make us hash 10 MB.
export const IsNewPassword = (field = 'password') =>
  applyDecorators(
    IsString({ message: `${field} is required` }),
    Length(8, 128, { message: 'Password must be 8 to 128 characters' }),
  );

// An EXISTING password being checked (not chosen): any non-empty string up to the ceiling. A wrong
// one is an error the service reports, not a validation error.
export const IsCurrentPassword = (field = 'password') =>
  applyDecorators(
    IsString({ message: `${field} is required` }),
    IsNotEmpty({ message: `${field} is required` }),
    MaxLength(128),
  );
