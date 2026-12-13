import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { IsCurrentPassword, IsNewPassword } from './password-fields';
import { IsUsername, normalizeUsername } from './username';

// POST /auth/reset-password: no login, the recovery code is the proof. The username rule is loose
// (like LoginBody): a wrong value is the same 401 as a wrong code, never a hint.
export class ResetPasswordBody {
  @Transform(({ value }) => normalizeUsername(value))
  @IsString({ message: 'username is required' })
  @IsNotEmpty({ message: 'username is required' })
  @MaxLength(30)
  username!: string;

  @IsString({ message: 'recoveryCode is required' })
  @IsNotEmpty({ message: 'recoveryCode is required' })
  @MaxLength(64)
  recoveryCode!: string;

  @IsNewPassword('newPassword')
  newPassword!: string;
}

// POST /auth/change-password
export class ChangePasswordBody {
  @IsCurrentPassword('currentPassword')
  currentPassword!: string;

  @IsNewPassword('newPassword')
  newPassword!: string;
}

// POST /auth/change-username: the same username rule as sign-up.
export class ChangeUsernameBody {
  @IsUsername()
  username!: string;
}

// POST /auth/recovery-code: a new code needs the current password.
export class NewRecoveryCodeBody {
  @IsCurrentPassword('password')
  password!: string;
}

// POST /auth/delete-account: typing your own username is the "are you sure". A password account
// also sends its password; a Google-only account has none, so the field is optional here and the
// service requires it when the account has a password.
export class DeleteAccountBody {
  @Transform(({ value }) => normalizeUsername(value))
  @IsString({ message: 'confirmUsername is required' })
  @IsNotEmpty({ message: 'confirmUsername is required' })
  @MaxLength(30)
  confirmUsername!: string;

  @IsOptional()
  @IsCurrentPassword('password')
  password?: string;
}
