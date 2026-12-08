import type { MatchReason, OpenItems, Outcome } from '../api/client';
import { OPEN_ITEM_LABEL } from '../labels';

// What is missing comes first: a student reading a card wants to see "Not met" and "Not known
// yet" before the things that are fine. Same order inside one outcome as the engine sent.
const OUTCOME_ORDER: Record<Outcome, number> = {
  not_met: 0,
  unknown: 1,
  check_yourself: 2,
  met: 3,
};

// "1 on your side · 2 the program doesn't state", only the kinds that are not zero. Empty when
// nothing is open, so the card shows no line at all.
export function openItemsLine(open: OpenItems): string {
  return (Object.keys(OPEN_ITEM_LABEL) as (keyof OpenItems)[])
    .filter((kind) => open[kind] > 0)
    .map((kind) => `${open[kind]} ${OPEN_ITEM_LABEL[kind]}`)
    .join(' · ');
}

export function orderReasons(reasons: MatchReason[]): MatchReason[] {
  // Array.prototype.sort is stable, so equal outcomes keep the engine's order.
  return [...reasons].sort(
    (a, b) => OUTCOME_ORDER[a.outcome] - OUTCOME_ORDER[b.outcome],
  );
}
