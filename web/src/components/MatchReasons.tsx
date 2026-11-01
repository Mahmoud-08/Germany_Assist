import type { MatchReason } from '../api/client';
import { OUTCOME_LABEL } from '../labels';
import { orderReasons } from '../lib/matches';
import { SourceNote } from './SourceNote';

// One row per requirement the engine judged. The outcome is a word (not only a colour), the
// message is the API's own sentence, and the program's source is one click away (trust rule).
export function MatchReasons({ reasons }: { reasons: MatchReason[] }) {
  return (
    <ul className="reasons">
      {orderReasons(reasons).map((reason, i) => (
        <li key={`${reason.rule}-${reason.code}-${i}`}>
          <span className={`outcome outcome-${reason.outcome}`}>
            {OUTCOME_LABEL[reason.outcome]}
          </span>{' '}
          {reason.message}
          {reason.source && <SourceNote source={reason.source} />}
        </li>
      ))}
    </ul>
  );
}
