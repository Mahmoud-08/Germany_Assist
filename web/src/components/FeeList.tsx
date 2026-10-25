import type { Fee } from '../api/client';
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

// Fees are information only (no fee filter, see decisions.md).
export function FeeList({ fees }: { fees: Fee[] }) {
  return (
    <section className="section">
      <h2>Fees</h2>
      {fees.length === 0 ? (
        <p>Not known yet.</p>
      ) : (
        <ul className="rows">
          {fees.map((fee) => (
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
      )}
    </section>
  );
}
