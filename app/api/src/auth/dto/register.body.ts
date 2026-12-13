import { IsString, Length } from 'class-validator';
import { IsUsername } from './username';

// POST /auth/register. The full rules apply here: this is where a password is chosen.
export class RegisterBody {
  @IsUsername()
  username!: string;

  // Length only, no "must contain a symbol": long passwords beat clever ones (NIST style).
  // 128 is a ceiling so nobody can make the server hash a 10 MB "password".
  @IsString({ message: 'password is required' })
  @Length(8, 128, { message: 'Password must be 8 to 128 characters' })
  password!: string;
}
