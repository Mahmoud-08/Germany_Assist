import { describe, expect, it } from 'vitest';
import { followLinks, MAX_DEPTH, type FollowStore } from './follow.js';
import type { PageRow } from './store.js';

const row = (
  url: string,
  depth: number,
  status: PageRow['status'] = 'queued',
): PageRow => ({
  id: `id:${url}`,
  url,
  host: new URL(url).host,
  status,
  failure: null,
  attempts: 0,
  depth,
});

// A store that remembers nothing but what the test asks about.
function fakeStore(existing: Record<string, PageRow['status']> = {}) {
  const calls: { depth: number; urls: string[] }[] = [];
  const edges: { from: string; to: string[] }[] = [];
  const store: FollowStore = {
    ensureLinkedPages: (urls, depth) => {
      calls.push({ depth, urls });
      return Promise.resolve(
        urls.map((u) => ({
          page: row(u, depth, existing[u] ?? 'queued'),
          created: !(u in existing),
        })),
      );
    },
    addLinks: (from, links) => {
      edges.push({ from, to: links.map((l) => l.toPageId) });
      return Promise.resolve(links.length);
    },
  };
  return { store, calls, edges };
}

const link = (path: string, label: string) => ({
  href: `https://uni.de${path}`,
  label,
});

describe('followLinks', () => {
  it('creates pages one level deeper, records the links and queues the new ones', async () => {
    const { store, calls, edges } = fakeStore({
      'https://uni.de/old': 'fetched',
    });
    const queued: string[] = [];
    const result = await followLinks(
      { store, enqueue: (p) => Promise.resolve(queued.push(p.url)) },
      row('https://uni.de/prog', 0, 'fetched'),
      [
        link('/admission', 'Admission requirements'),
        link('/old', 'Application'),
        link('/contact', 'Contact'),
      ],
    );
    expect(calls).toEqual([
      { depth: 1, urls: ['https://uni.de/admission', 'https://uni.de/old'] },
    ]);
    expect(edges[0].to).toHaveLength(2);
    // The page that was already fetched is not queued again.
    expect(queued).toEqual(['https://uni.de/admission']);
    expect(result).toEqual({ chosen: 2, newPages: 1, newEdges: 2 });
  });

  it(`does not follow links from a page at depth ${MAX_DEPTH}`, async () => {
    const { store, calls } = fakeStore();
    const result = await followLinks(
      { store, enqueue: () => Promise.resolve() },
      row('https://uni.de/deep', MAX_DEPTH, 'fetched'),
      [link('/admission', 'Admission requirements')],
    );
    expect(calls).toEqual([]);
    expect(result.chosen).toBe(0);
  });

  it('does nothing when no link looks like a requirement', async () => {
    const { store, calls } = fakeStore();
    const result = await followLinks(
      { store, enqueue: () => Promise.resolve() },
      row('https://uni.de/prog', 0, 'fetched'),
      [link('/lab', 'Our laboratories')],
    );
    expect(calls).toEqual([]);
    expect(result).toEqual({ chosen: 0, newPages: 0, newEdges: 0 });
  });
});
