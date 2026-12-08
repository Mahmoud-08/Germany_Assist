import { protectedBecause, ProtectionFields } from './daad.sync';

// The rule that keeps the DAAD sync away from work a person did (GM-28d).
describe('protectedBecause', () => {
  const plain: ProtectionFields = {
    verificationStatus: 'unverified',
    requirementsCheckedAt: null,
    stepsCheckedAt: null,
    source: { contentHash: 'abc123' },
  };

  it('a plain DAAD import is not protected', () => {
    expect(protectedBecause(plain)).toEqual([]);
  });

  it.each([
    [{ source: { contentHash: 'manual-entry' } }, 'entered by hand'],
    [{ verificationStatus: 'verified' }, 'verified'],
    [{ requirementsCheckedAt: new Date() }, 'requirements checked'],
    [{ stepsCheckedAt: new Date() }, 'steps checked'],
  ])('protects a program that is %o', (change, reason) => {
    expect(protectedBecause({ ...plain, ...change })).toEqual([reason]);
  });

  it('lists every reason that applies, not only the first', () => {
    expect(
      protectedBecause({
        ...plain,
        source: { contentHash: 'manual-entry' },
        requirementsCheckedAt: new Date(),
      }),
    ).toEqual(['entered by hand', 'requirements checked']);
  });
});
