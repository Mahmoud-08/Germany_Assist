import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';

// Checks the ID token that Google's "Sign in with Google" button gives the browser (GM-41).
// verifyIdToken fetches Google's public keys and checks the signature, that the token was made
// for OUR client ID (audience), that Google issued it, and that it hasn't expired.
//
// Its own small class so the e2e tests can replace it with a fake: tests can't sign in to Google.
@Injectable()
export class GoogleVerifier {
  private readonly clientId: string | undefined;
  private readonly client = new OAuth2Client();

  constructor(config: ConfigService) {
    // An empty GOOGLE_CLIENT_ID= line in .env counts as "not set up".
    this.clientId = config.get<string>('GOOGLE_CLIENT_ID') || undefined;
  }

  // Google's stable account id (`sub`), or null when the token isn't a valid one for our app.
  // We use only `sub`: no email, no name, no picture (decided in GM-41: store as little as we can).
  async verify(idToken: string): Promise<string | null> {
    if (!this.clientId) {
      throw new ServiceUnavailableException('Google sign-in is not set up');
    }
    try {
      const ticket = await this.client.verifyIdToken({
        idToken,
        audience: this.clientId,
      });
      return ticket.getPayload()?.sub ?? null;
    } catch {
      return null; // bad signature, wrong audience, expired, or not a JWT at all
    }
  }
}
