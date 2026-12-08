import { describe, expect, it } from 'vitest';
import type { ApplicantGroup, Fee } from '../api/client';
import { egyptianFees } from './egyptianFees';

// Only kind and applicantGroup matter to the function; the rest is filler to satisfy the type.
function fee(
  kind: Fee['kind'],
  applicantGroup: ApplicantGroup,
  id = `${kind}-${applicantGroup}`,
): Fee {
  return {
    id,
    kind,
    amount: '100',
    currency: 'EUR',
    isApproximate: false,
    applicantGroup,
    per: 'semester',
    validFor: null,
    status: 'yes',
    lastVerifiedAt: null,
    source: { url: 'https://example.org', quote: 'q', fetchedAt: '2026-11-01' },
  };
}

const ids = (fees: Fee[]) => egyptianFees(fees).map((f) => f.id);

describe('egyptianFees', () => {
  it('prefers the non_eu row over the all row', () => {
    expect(ids([fee('tuition', 'all'), fee('tuition', 'non_eu')])).toEqual([
      'tuition-non_eu',
    ]);
  });

  it('falls back to the all row when there is no non_eu row', () => {
    expect(ids([fee('tuition', 'eu'), fee('tuition', 'all')])).toEqual([
      'tuition-all',
    ]);
  });

  it('never shows an eu row, so an eu-only fee gives nothing', () => {
    expect(ids([fee('tuition', 'eu')])).toEqual([]);
  });

  it('decides each kind of fee on its own', () => {
    const rows = [
      fee('tuition', 'eu'),
      fee('tuition', 'non_eu'),
      fee('semester_contribution', 'all'),
    ];
    expect(ids(rows)).toEqual(['tuition-non_eu', 'semester_contribution-all']);
  });

  it('keeps every non_eu row of a kind (e.g. two amounts)', () => {
    expect(
      ids([fee('tuition', 'non_eu', 'a'), fee('tuition', 'non_eu', 'b')]),
    ).toEqual(['a', 'b']);
  });

  it('returns nothing for no fees and does not change the list it was given', () => {
    expect(egyptianFees([])).toEqual([]);
    const rows = [fee('tuition', 'all'), fee('tuition', 'non_eu')];
    const copy = [...rows];
    egyptianFees(rows);
    expect(rows).toEqual(copy);
  });
});
