import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';

// Password hashing (GM-41) with Node's built-in argon2id (Node 24.7 or newer), so there is no
// native npm package to compile on Windows. Pure functions: no database, no Nest, easy to test.
//
// The stored value is one PHC-style string that carries everything needed to check it later:
//   $argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>
// Because the settings travel with each hash, we can raise them later and old hashes still verify.

// OWASP Password Storage Cheat Sheet, minimum for argon2id: 19 MiB memory, 2 passes, 1 lane.
// Verify against the current cheat sheet before changing them.
const PARAMS = { memory: 19456, passes: 2, parallelism: 1 };
const SALT_BYTES = 16;
const TAG_BYTES = 32;

function derive(
  password: string,
  salt: Buffer,
  p: { memory: number; passes: number; parallelism: number },
  tagLength: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    argon2(
      'argon2id',
      { message: password, nonce: salt, tagLength, ...p },
      (err, key) => (err ? reject(err) : resolve(key)),
    );
  });
}

// PHC strings use base64 without the "=" padding.
const b64 = (buf: Buffer) => buf.toString('base64').replace(/=+$/, '');

export async function hashPassword(password: string): Promise<string> {
  // A new random salt per password: two people with the same password get different hashes.
  const salt = randomBytes(SALT_BYTES);
  const hash = await derive(password, salt, PARAMS, TAG_BYTES);
  const { memory: m, passes: t, parallelism: p } = PARAMS;
  return `$argon2id$v=19$m=${m},t=${t},p=${p}$${b64(salt)}$${b64(hash)}`;
}

const PHC =
  /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

// True only if the password matches. Anything odd in the stored string is simply "no match",
// never a crash, so a broken row can't take the login route down.
export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const m = PHC.exec(stored);
  if (!m) return false;
  const salt = Buffer.from(m[4], 'base64');
  const expected = Buffer.from(m[5], 'base64');
  try {
    const actual = await derive(
      password,
      salt,
      { memory: Number(m[1]), passes: Number(m[2]), parallelism: Number(m[3]) },
      expected.length,
    );
    // Constant-time compare: a normal === stops at the first different byte, and that timing
    // difference can leak how much of the hash an attacker guessed right.
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

// GM-57. Login for a name that does not exist (or a Google-only account) used to return at once,
// while a real account spent ~50 ms hashing. Anyone with a stopwatch could list usernames. Now the
// "no such user" path hashes too, against a fixed throwaway hash, so both take about the same time.
// Computed once, on first use (the promise is kept), never stored anywhere.
let dummyHash: Promise<string> | undefined;

// Always false: a real password can never be "accepted" by the dummy.
export async function verifyAgainstDummy(password: string): Promise<false> {
  dummyHash ??= hashPassword('dummy password, never matches an account');
  await verifyPassword(password, await dummyHash);
  return false;
}
