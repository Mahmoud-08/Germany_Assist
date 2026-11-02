import type { MatchReason, Outcome } from '../api/client';

// What is missing comes first: a student reading a card wants to see "Not met" and "Not known
// yet" before the things that are fine. Same order inside one outcome as the engine sent.
const OUTCOME_ORDER: Record<Outcome, number> = {
  not_met: 0,
  unknown: 1,
  check_yourself: 2,
  met: 3,
};

export function orderReasons(reasons: MatchReason[]): MatchReason[] {
  // Array.prototype.sort is stable, so equal outcomes keep the engine's order.
  return [...reasons].sort(
    (a, b) => OUTCOME_ORDER[a.outcome] - OUTCOME_ORDER[b.outcome],
  );
}
