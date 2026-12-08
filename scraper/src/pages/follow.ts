import type { PageLink } from './extract.js';
import { selectLinks } from './links.js';
import type { PageRow, PageStore } from './store.js';

// Pages at this depth are read, but their links are not followed. 0 = a program website,
// 1 = linked from it (the admission page), 2 = linked from that (the SPO PDF on the admission page).
export const MAX_DEPTH = 2;

export interface FollowResult {
  chosen: number;
  newPages: number;
  newEdges: number;
}

export type FollowStore = Pick<PageStore, 'ensureLinkedPages' | 'addLinks'>;

// Takes the links of a page we just read, keeps the requirement-looking ones (selectLinks), makes a
// page row for each (one level deeper), records the edges, and puts the waiting ones on the queue.
// Used by the fetch job (after a good fetch) and by `pages:follow` (for pages already stored), so
// both do exactly the same thing. Safe to repeat: rows and edges are unique, and a page already on
// the queue is not queued twice.
export async function followLinks(
  deps: {
    store: FollowStore;
    enqueue: (page: PageRow) => Promise<unknown>;
  },
  page: PageRow,
  links: PageLink[],
  baseUrl: string = page.url,
): Promise<FollowResult> {
  if (page.depth >= MAX_DEPTH) return { chosen: 0, newPages: 0, newEdges: 0 };
  const chosen = selectLinks(links, baseUrl);
  if (chosen.length === 0) return { chosen: 0, newPages: 0, newEdges: 0 };

  const targets = await deps.store.ensureLinkedPages(
    chosen.map((c) => c.href),
    page.depth + 1,
  );
  // ensureLinkedPages returns rows in the order of the URLs it was given, and drops the #fragment
  // (selectLinks already did), so chosen[i] belongs to targets[i].
  const newEdges = await deps.store.addLinks(
    page.id,
    targets
      // A link that leads back to the page itself (through a redirect) is not an edge.
      .map((t, i) => ({
        toPageId: t.page.id,
        label: chosen[i].label,
        score: chosen[i].score,
      }))
      .filter((l) => l.toPageId !== page.id),
  );
  for (const t of targets) {
    if (t.page.status === 'queued') await deps.enqueue(t.page);
  }
  return {
    chosen: chosen.length,
    newPages: targets.filter((t) => t.created).length,
    newEdges,
  };
}
