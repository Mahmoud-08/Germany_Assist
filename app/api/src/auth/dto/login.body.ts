import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { normalizeUsername } from './username';

// POST /auth/login. Looser than RegisterBody on purpose: if the register rules ever get stricter,
// people with an older password must still be able to log in. A wrong value is a 401, not a 400.
export class LoginBody {
  @Transform(({ value }) => normalizeUsername(value))
  @IsString({ message: 'username is required' })
  @IsNotEmpty({ message: 'username is required' })
  @MaxLength(30)
  username!: string;

  @IsString({ message: 'password is required' })
  @IsNotEmpty({ message: 'password is required' })
  @MaxLength(128)
  password!: string;
}
