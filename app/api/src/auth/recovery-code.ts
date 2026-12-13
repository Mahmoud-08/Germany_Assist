import { createHash, randomBytes } from 'node:crypto';

// GM-57. The recovery code is how someone with no email gets back into a password account: shown
// once at sign-up, and a new one after every use. 16 characters from the Crockford base32
// alphabet = 80 random bits, written XXXX-XXXX-XXXX-XXXX. The alphabet has no I, L, O or U, so a
// code copied by hand is hard to misread. Pure functions: no database, no Nest.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // 32 symbols = 5 bits each
const CODE_LENGTH = 16; // 16 x 5 = 80 bits

export function generateRecoveryCode(): string {
  const bytes = randomBytes(10); // exactly 80 bits
  let bits = '';
  for (const b of bytes) bits += b.toString(2).padStart(8, '0');
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += ALPHABET[parseInt(bits.slice(i * 5, i * 5 + 5), 2)];
  }
  return code.match(/.{4}/g)!.join('-');
}

// What a person might type (lower case, spaces, missing dashes, "O" for zero, "l" for one) turned
// into the canonical 16 characters, or null if it can never be a code. Crockford's own rule.
export function normalizeRecoveryCode(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const clean = input
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/[IL]/g, '1')
    .replace(/O/g, '0');
  if (clean.length !== CODE_LENGTH) return null;
  for (const ch of clean) if (!ALPHABET.includes(ch)) return null;
  return clean;
}

// SHA-256 of the canonical form is what the database keeps. A fast hash is fine here for the same
// reason as for refresh tokens: 80 random bits cannot be guessed, even at billions per second.
export function hashRecoveryCode(code: string): string | null {
  const clean = normalizeRecoveryCode(code);
  return clean ? createHash('sha256').update(clean).digest('hex') : null;
}
