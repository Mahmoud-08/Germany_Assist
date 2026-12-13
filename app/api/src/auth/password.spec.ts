import { hashPassword, verifyAgainstDummy, verifyPassword } from './password';

describe('password hashing', () => {
  it('writes a PHC string with the argon2id settings', async () => {
    const stored = await hashPassword('correct horse');
    expect(stored).toMatch(
      /^\$argon2id\$v=19\$m=19456,t=2,p=1\$[A-Za-z0-9+/]+\$[A-Za-z0-9+/]+$/,
    );
  });

  it('accepts the right password and refuses a wrong one', async () => {
    const stored = await hashPassword('correct horse');
    expect(await verifyPassword('correct horse', stored)).toBe(true);
    expect(await verifyPassword('correct horsE', stored)).toBe(false);
    expect(await verifyPassword('', stored)).toBe(false);
  });

  it('gives the same password a different hash each time (random salt)', async () => {
    const a = await hashPassword('same password');
    const b = await hashPassword('same password');
    expect(a).not.toBe(b);
    expect(await verifyPassword('same password', a)).toBe(true);
    expect(await verifyPassword('same password', b)).toBe(true);
  });

  it('treats a broken stored value as "no match" instead of crashing', async () => {
    expect(await verifyPassword('x', '')).toBe(false);
    expect(await verifyPassword('x', 'plain-text-password')).toBe(false);
    expect(
      await verifyPassword('x', '$argon2id$v=19$m=1,t=1,p=1$c2FsdA$aGFzaA'),
    ).toBe(false); // memory too small for argon2
    expect(await verifyPassword('x', '$bcrypt$whatever')).toBe(false);
  });
});

describe('verifyAgainstDummy (GM-57)', () => {
  it('always says no, and takes the time of a real hash check', async () => {
    await verifyAgainstDummy('warm up'); // first call also builds the dummy hash
    const t0 = Date.now();
    expect(await verifyAgainstDummy('anything')).toBe(false);
    // argon2 with 19 MiB takes tens of ms; a skipped hash would be < 1 ms.
    expect(Date.now() - t0).toBeGreaterThan(5);
  });
});
