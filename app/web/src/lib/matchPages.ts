import type { MatchItem } from '../api/client';

// What "Show more" has loaded for ONE group, on top of the first page the first answer carried.
// Lives only as long as the answer it belongs to: a new profile means a new answer and no pages.
export interface MorePages {
  items: MatchItem[];
  // The last page loaded (the first answer was page 1).
  page: number;
  loading: boolean;
  error?: string;
}

export const NO_MORE: MorePages = { items: [], page: 1, loading: false };

// A group shows its first page plus every page loaded after it, in the order the API sent them.
export function visibleItems(
  first: MatchItem[],
  more: MorePages = NO_MORE,
): MatchItem[] {
  return more.items.length === 0 ? first : [...first, ...more.items];
}

// How many programs of the group are still not on the page. The API's total is the full size of
// the group, so this stays right however many pages are loaded.
export function remaining(total: number, shown: number): number {
  return Math.max(0, total - shown);
}

// The label of the button: it never promises more programs than are left.
export function moreLabel(left: number, pageSize: number): string {
  return `Show ${Math.min(left, pageSize)} more`;
}
