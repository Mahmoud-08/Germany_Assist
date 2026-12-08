import type { Fee } from '../api/client';
import { egyptianFees } from '../lib/egyptianFees';
import { FEE_LABEL, PER_LABEL } from '../labels';
import { SourceNote } from './SourceNote';

function describe(fee: Fee): string {
  if (fee.status === 'no') return 'None';
  if (fee.status === 'unknown' || fee.amount === null) return 'Not known yet';
  const amount = `${fee.isApproximate ? 'about ' : ''}${Number(fee.amount)} ${fee.currency ?? ''}`.trim();
  return [amount, fee.per && PER_LABEL[fee.per], fee.validFor && `(${fee.validFor})`]
    .filter(Boolean)
    .join(' ');
}

// The two fees every student asks about. If none of our rows applies to applicants from outside
// the EU, the page says so for these instead of staying silent.
const ALWAYS_SHOWN = ['tuition', 'semester_contribution'] as const;

// Fees are information only (no fee filter, see decisions.md). Only the rows that apply to
// applicants from outside the EU are shown, which includes Egypt.
export function FeeList({ fees }: { fees: Fee[] }) {
  const rows = egyptianFees(fees);
  const missing = ALWAYS_SHOWN.filter(
    (kind) => !rows.some((r) => r.kind === kind),
  );
  return (
    <section className="section">
      <h2>Fees</h2>
      {fees.length === 0 ? (
        <p>Not known yet.</p>
      ) : (
        <>
          <p className="card-meta">
            Shown for applicants from outside the EU, which includes Egypt.
          </p>
          <ul className="rows">
            {missing.map((kind) => (
              <li key={kind}>
                <p>
                  <strong>{FEE_LABEL[kind]}</strong>
                  {' · '}
                  Not known yet for applicants from outside the EU
                </p>
              </li>
            ))}
            {rows.map((fee) => (
              <li key={fee.id}>
                <p>
                  <strong>{FEE_LABEL[fee.kind] ?? fee.kind}</strong>
                  {' · '}
                  {describe(fee)}
                </p>
                <SourceNote source={fee.source} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
