import {
  generateRecoveryCode,
  hashRecoveryCode,
  normalizeRecoveryCode,
} from './recovery-code';

describe('recovery code (GM-57)', () => {
  it('has the form XXXX-XXXX-XXXX-XXXX from the Crockford alphabet', () => {
    for (let i = 0; i < 50; i++) {
      expect(generateRecoveryCode()).toMatch(
        /^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){3}$/,
      );
    }
  });

  it('is random: 200 codes, no repeats', () => {
    const codes = new Set(Array.from({ length: 200 }, generateRecoveryCode));
    expect(codes.size).toBe(200);
  });

  it('normalises what a person might type', () => {
    const code = generateRecoveryCode();
    const plain = code.replace(/-/g, '');
    expect(normalizeRecoveryCode(code)).toBe(plain);
    expect(normalizeRecoveryCode(code.toLowerCase())).toBe(plain);
    expect(normalizeRecoveryCode(` ${code.replace(/-/g, ' ')} `)).toBe(plain);
    expect(normalizeRecoveryCode('OOOO-IIII-llll-0000')).toBe(
      '0000111111110000',
    );
  });

  it('refuses anything that cannot be a code', () => {
    expect(normalizeRecoveryCode(undefined)).toBeNull();
    expect(normalizeRecoveryCode(42)).toBeNull();
    expect(normalizeRecoveryCode('')).toBeNull();
    expect(normalizeRecoveryCode('ABCD-EFGH')).toBeNull(); // too short
    expect(normalizeRecoveryCode('ABCD-EFGH-JKMN-PQRU')).toBeNull(); // U is not in the alphabet
    expect(normalizeRecoveryCode('ABCD-EFGH-JKMN-PQRST')).toBeNull(); // too long
  });

  it('hashes the canonical form, so typing style does not matter', () => {
    const code = generateRecoveryCode();
    expect(hashRecoveryCode(code)).toBe(hashRecoveryCode(code.toLowerCase()));
    expect(hashRecoveryCode(code)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashRecoveryCode('nonsense')).toBeNull();
  });
});
