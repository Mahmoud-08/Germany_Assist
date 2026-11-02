import type { Fee } from '../api/client';

// Egyptian applicants are non-EU. For each kind of fee (tuition, semester contribution...), use
// the `non_eu` rows; if there are none, the `all` rows; an `eu` row is never shown, because it does
// not apply to them. Same rule as egyptianDeadlines. A kind with nothing left is simply absent:
// the page then says "Not known yet", it never shows another group's price.
export function egyptianFees(fees: Fee[]): Fee[] {
  const kinds = [...new Set(fees.map((f) => f.kind))];
  return kinds.flatMap((kind) => {
    const rows = fees.filter((f) => f.kind === kind);
    const nonEu = rows.filter((f) => f.applicantGroup === 'non_eu');
    return nonEu.length > 0
      ? nonEu
      : rows.filter((f) => f.applicantGroup === 'all');
  });
}
