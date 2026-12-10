import { describe, expect, it } from 'vitest';
import { contactEmailOf } from './contactEmail';

describe('contactEmailOf', () => {
  it('gives the stored address', () => {
    expect(contactEmailOf({ contactEmail: 'master@uni.de' })).toBe(
      'master@uni.de',
    );
  });

  it('is null when there is no email (never a guess)', () => {
    expect(contactEmailOf(null)).toBeNull();
    expect(contactEmailOf({})).toBeNull();
    expect(contactEmailOf({ jointDegree: true })).toBeNull();
  });

  it('is null for anything that is not one plain address', () => {
    for (const odd of [42, '', 'not-an-email', 'a@x.de,b@x.de', 'a@x.de?subject=Hi'])
      expect(contactEmailOf({ contactEmail: odd })).toBeNull();
  });
});
