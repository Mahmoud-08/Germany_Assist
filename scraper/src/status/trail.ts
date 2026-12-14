import type pg from 'pg';

// GM-67: the way from a program's website to each page we stored, in plain words: which link text
// was clicked on which page. Built from tables we already keep (page, page_link, page_version), so
// a future program or a person checking a fact can follow the same steps by hand.

export interface TrailPage {
  id: string;
  url: string;
  status: 'queued' | 'fetched' | 'failed';
  failure: string | null;
  isPdf: boolean;
  origin: string | null;
}

export interface TrailEdge {
  from: string;
  to: string;
  label: string;
}

export interface TrailProgram {
  daadRef: string | null;
  name: string;
  university: string;
  root: TrailPage | null;
}

function describe(p: TrailPage): string {
  const kind = p.isPdf ? 'PDF' : 'page';
  const state =
    p.status === 'fetched'
      ? p.origin && p.origin !== 'fetch'
        ? `stored, ${p.origin === 'manual' ? 'saved by hand' : 'read in Chrome'}`
        : 'stored'
      : p.status === 'failed'
        ? `FAILED: ${p.failure}`
        : 'not fetched yet';
  return `${kind} ${p.url} (${state})`;
}

// One markdown block per program. Pages reached two ways are shown under the first one only.
export function formatTrail(
  program: TrailProgram,
  pages: Map<string, TrailPage>,
  edges: TrailEdge[],
): string {
  const title = `## ${program.university}: ${program.name}${program.daadRef ? ` (DAAD ${program.daadRef})` : ''}`;
  if (!program.root) return `${title}\n\nNo program website stored.\n`;
  const lines = [title, '', `1. Program website: ${describe(program.root)}`];
  const out = (from: string) => edges.filter((e) => e.from === from);
  const shown = new Set([program.root.id]);
  for (const e1 of out(program.root.id)) {
    const p1 = pages.get(e1.to);
    if (!p1 || shown.has(p1.id)) continue;
    shown.add(p1.id);
    lines.push(`   - clicked "${e1.label}" → ${describe(p1)}`);
    for (const e2 of out(p1.id)) {
      const p2 = pages.get(e2.to);
      if (!p2 || shown.has(p2.id)) continue;
      shown.add(p2.id);
      lines.push(`     - then clicked "${e2.label}" → ${describe(p2)}`);
    }
  }
  return lines.join('\n') + '\n';
}

// Pages and links two steps from the given website pages.
export async function loadTrailData(
  pool: pg.Pool,
  rootIds: string[],
): Promise<{ pages: Map<string, TrailPage>; edges: TrailEdge[] }> {
  const { rows: edges } = await pool.query<{
    from: string;
    to: string;
    label: string;
  }>(
    `select l.from_page_id as "from", l.to_page_id as "to", l.label
     from page_link l
     where l.from_page_id = any($1::uuid[])
        or l.from_page_id in (select to_page_id from page_link where from_page_id = any($1::uuid[]))
     order by l.score desc, l.label`,
    [rootIds],
  );
  const ids = [...new Set([...rootIds, ...edges.map((e) => e.to)])];
  const { rows } = await pool.query<{
    id: string;
    url: string;
    status: TrailPage['status'];
    failure: string | null;
    content_type: string | null;
    origin: string | null;
  }>(
    `select p.id, p.url, p.status::text, p.failure::text, v.content_type, v.origin::text
     from page p
     left join lateral (
       select content_type, origin from page_version where page_id = p.id
       order by last_seen_at desc limit 1
     ) v on true
     where p.id = any($1::uuid[])`,
    [ids],
  );
  const pages = new Map(
    rows.map((r) => [
      r.id,
      {
        id: r.id,
        url: r.url,
        status: r.status,
        failure: r.failure,
        isPdf: r.content_type === 'application/pdf' || /\.pdf$/i.test(r.url),
        origin: r.origin,
      },
    ]),
  );
  return { pages, edges };
}
