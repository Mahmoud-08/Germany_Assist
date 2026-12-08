// Talking to DAAD (GM-28d, moved here from the one-off scripts/pull-daad.ts of GM-28). Only fetches
// and checks the SHAPE of what comes back; whether the answer is believable is daad.guard.ts.
//
// Rules kept from GM-28: one request every 2 seconds, 429 waits Retry-After (or a minute) up to 5
// times, 5xx retries twice with growing pauses, 403 stops everything.
import { z } from 'zod';

export const DEFAULT_BASE_URL = 'https://www2.daad.de';
const SEARCH_PATH =
  '/deutschland/studienangebote/international-programmes/api/solr/en/search.json';
export const detailPath = (id: number) =>
  `/deutschland/studienangebote/international-programmes/en/detail/${id}/`;

// The two DAAD filters that define v1 (CLAUDE.md): Master's (degree[]=2) in Engineering Sciences
// (subjectGroup 56), and the Computer Science area (subjectGroup 193, fos 226). A program can be in
// both, so ids are merged.
export const SCOPES = [
  { name: 'engineering', query: 'subjectGroup[]=56' },
  { name: 'computer_science', query: 'subjectGroup[]=193&fos[]=226' },
] as const;
export type ScopeName = (typeof SCOPES)[number]['name'];

export const INSTITUTION_TYPES = [
  { name: 'university', value: 1 },
  { name: 'applied_sciences', value: 2 },
  { name: 'fine_arts', value: 3 },
  { name: 'research_institute', value: 99 },
] as const;

// One row of DAAD's search answer. Only the fields we use are checked; the rest is kept as is in
// the saved list.json (passthrough), so nothing DAAD sends is lost.
const listRow = z
  .object({
    id: z.number().int().positive(),
    courseName: z.string(),
    academy: z.string(),
    subject: z.string().nullable().optional(),
    link: z.string(),
  })
  .passthrough();
export type ListRow = z.infer<typeof listRow>;

const searchAnswer = z.object({
  numResults: z.number().int().nonnegative(),
  courses: z.array(listRow),
});
export type SearchAnswer = z.infer<typeof searchAnswer>;

// 403 = not allowed. We stop for good: going on would only get us blocked harder.
export class BlockedError extends Error {}

export interface DaadClientOptions {
  baseUrl?: string;
  delayMs?: number;
  userAgent?: string;
  // Replaceable so tests do not really wait.
  sleep?: (ms: number) => Promise<void>;
}

const realSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
const MAX_RATE_LIMIT_WAITS = 5;

export function createDaadClient(options: DaadClientOptions = {}) {
  const baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;
  const delayMs = options.delayMs ?? 2000;
  const userAgent = options.userAgent ?? 'GermanyAssist-research/0.2';
  const sleep = options.sleep ?? realSleep;
  let lastRequestAt = 0;

  // Every request goes through here, so the pace holds for the whole run, not per function.
  async function get(path: string): Promise<{ status: number; body: string }> {
    const url = baseUrl + path;
    let serverErrors = 0;
    let rateLimitWaits = 0;
    for (;;) {
      const wait = lastRequestAt + delayMs - Date.now();
      if (wait > 0) await sleep(wait);
      lastRequestAt = Date.now();
      const res = await fetch(url, { headers: { 'User-Agent': userAgent } });
      if (res.status === 403) throw new BlockedError(`403 for ${url}`);
      if (res.status === 429) {
        rateLimitWaits++;
        if (rateLimitWaits > MAX_RATE_LIMIT_WAITS) {
          throw new BlockedError(
            `still 429 after ${MAX_RATE_LIMIT_WAITS} waits for ${url}`,
          );
        }
        const seconds = Number(res.headers.get('retry-after')) || 60;
        await sleep(seconds * 1000);
        continue;
      }
      if (res.status >= 500 && serverErrors < 2) {
        serverErrors++;
        await sleep(delayMs * serverErrors * 2);
        continue;
      }
      return { status: res.status, body: await res.text() };
    }
  }

  // One filter query for Master's programs. Throws on a wrong status or a wrong shape; the COUNT is
  // not judged here (daad.guard.ts does that, against the last accepted run).
  async function search(query: string, limit = 3000): Promise<SearchAnswer> {
    const { status, body } = await get(
      `${SEARCH_PATH}?degree[]=2&${query}&limit=${limit}`,
    );
    if (status !== 200) throw new Error(`DAAD search ${query}: HTTP ${status}`);
    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch {
      throw new Error(`DAAD search ${query}: the answer is not JSON`);
    }
    const parsed = searchAnswer.safeParse(json);
    if (!parsed.success) {
      throw new Error(
        `DAAD search ${query}: unexpected shape (${parsed.error.issues[0]?.message})`,
      );
    }
    return parsed.data;
  }

  async function detailPage(id: number) {
    return get(detailPath(id));
  }

  return { get, search, detailPage };
}
export type DaadClient = ReturnType<typeof createDaadClient>;

// The filter tree saved by hand (_inbox/daad_eng_cs_filter_tree.json, 2026-10-31): which areas and
// CS subjects exist and the query for each. Its counts are old and are NOT checked any more; the
// guard checks instead that every listed program got an area.
export interface TreeNode {
  level: number;
  name: string;
  parent: string | null;
  urlValue: string;
}

export interface DaadTagsFile {
  fetchedAt: string;
  areas: Record<string, number[]>;
  csSubjects: Record<string, number[]>;
  institutionTypes: Record<string, number[]>;
}

// Asks DAAD once per area, per CS subject and per institution type (about 43 requests).
export async function fetchTags(
  client: DaadClient,
  tree: TreeNode[],
): Promise<DaadTagsFile> {
  const out: DaadTagsFile = {
    fetchedAt: new Date().toISOString(),
    areas: {},
    csSubjects: {},
    institutionTypes: {},
  };
  const ids = async (query: string) => {
    const answer = await client.search(query);
    if (answer.courses.length !== answer.numResults) {
      throw new Error(
        `DAAD tags ${query}: says ${answer.numResults}, sent ${answer.courses.length}`,
      );
    }
    return answer.courses.map((c) => c.id);
  };
  for (const node of tree.filter((n) => n.level === 2)) {
    out.areas[node.name] = await ids(node.urlValue);
  }
  for (const node of tree.filter(
    (n) => n.level === 3 && n.parent === 'Computer Science',
  )) {
    out.csSubjects[node.name] = await ids(node.urlValue);
  }
  for (const type of INSTITUTION_TYPES) {
    out.institutionTypes[type.name] = await ids(`tyi[]=${type.value}`);
  }
  return out;
}
