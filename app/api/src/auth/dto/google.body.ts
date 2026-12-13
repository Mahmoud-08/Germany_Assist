import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { IsUsername } from './username';

// POST /auth/google: `credential` is the ID token Google's button hands the browser.
export class GoogleBody {
  @IsString({ message: 'credential is required' })
  @IsNotEmpty({ message: 'credential is required' })
  @MaxLength(4096)
  credential!: string;
}

// POST /auth/google/complete: the ticket from POST /auth/google plus the chosen username.
export class GoogleCompleteBody {
  @IsString({ message: 'signupTicket is required' })
  @IsNotEmpty({ message: 'signupTicket is required' })
  @MaxLength(4096)
  signupTicket!: string;

  @IsUsername()
  username!: string;
}
