import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleVerifier } from './google-verifier';

// Only the "not set up" rule: checking a real token needs Google's servers. The e2e tests use a
// fake verifier for the rest of the Google flow.
const withClientId = (clientId: string | undefined) =>
  new GoogleVerifier({ get: () => clientId } as unknown as ConfigService);

describe('GoogleVerifier', () => {
  it('answers 503 when GOOGLE_CLIENT_ID is not set', async () => {
    await expect(withClientId(undefined).verify('token')).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('treats an empty GOOGLE_CLIENT_ID= line as not set', async () => {
    await expect(withClientId('').verify('token')).rejects.toThrow(
      ServiceUnavailableException,
    );
  });
});
