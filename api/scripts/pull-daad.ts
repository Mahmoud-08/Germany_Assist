// One-off pull of the DAAD International Programmes pages for Master's programs in
// Engineering Sciences and Computer Science (GM-28). Saves everything raw under _inbox/daad/
// (gitignored, never commit). Nothing is parsed or written to the database here.
//
//   npm run pull:daad             full pull
//   npm run pull:daad -- --limit 5   trial on 5 programs
//   npm run pull:daad -- --tags      which area, CS subject and institution type each id is in
//
// Re-running skips detail pages that are already saved. Delete a file to fetch it again.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const BASE = 'https://www2.daad.de';
const SEARCH = `${BASE}/deutschland/studienangebote/international-programmes/api/solr/en/search.json`;
const OUT = join(__dirname, '..', '..', '_inbox', 'daad');
const DETAIL_DIR = join(OUT, 'detail');
const DELAY_MS = 2000;
const USER_AGENT = 'GermanyAssist-research/0.1';

// degree[]=2 is "Master's degree". Two scopes: all of Engineering Sciences (subjectGroup 56),
// and the Computer Science area (subjectGroup 193, fos 226). Expected counts, checked 2026-11-01:
// 467 and 284. A program can sit in both, so the ids are merged.
const SCOPES = [
  { name: 'engineering', query: 'degree[]=2&subjectGroup[]=56', expected: 467 },
  {
    name: 'computer_science',
    query: 'degree[]=2&subjectGroup[]=193&fos[]=226',
    expected: 284,
  },
];

// Master's programs that are CS-like or data-like but DAAD files under other subjects (Mathematics,
// Statistics, Linguistics, Neuroscience...), so the two scopes above miss them. Checked 2026-11-01:
// the first 10 come from the owner's browser-assistant list (Mathematics and Physics review), the
// rest from our own diff of all 1,765 Master's programs. A judgement list, owner can drop any id.
const EXTRA_IDS = [
  10507, 4417, 7973, 11118, 4679, 7885, 11110, 3690, 4770, 4579, 4734, 4850,
  4443, 7708, 4239, 8294, 5292, 6262, 9735, 3885, 8355, 8556, 6567,
];

interface ListEntry {
  id: number;
  courseName: string;
  academy: string;
  link: string;
}

interface ManifestRow {
  id: number;
  url: string;
  fetchedAt: string;
  status: number;
  bytes: number;
  sha256: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// 403 means "not allowed": we stop for good, because continuing would only get us blocked harder.
class BlockedError extends Error {}

// 429 means "too fast, slow down". The site often says how long to wait (Retry-After, in seconds).
// We wait that long (or a minute) and try again, a few times, then give up and stop.
const MAX_RATE_LIMIT_WAITS = 5;

async function get(url: string): Promise<{ status: number; body: string }> {
  let attempt = 0;
  let rateLimitWaits = 0;
  for (;;) {
    attempt++;
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (res.status === 403) throw new BlockedError(`403 for ${url}`);
    if (res.status === 429) {
      rateLimitWaits++;
      if (rateLimitWaits > MAX_RATE_LIMIT_WAITS) {
        throw new BlockedError(
          `still 429 after ${MAX_RATE_LIMIT_WAITS} waits for ${url}`,
        );
      }
      const seconds = Number(res.headers.get('retry-after')) || 60;
      console.log(
        `429: waiting ${seconds}s (${rateLimitWaits}/${MAX_RATE_LIMIT_WAITS})`,
      );
      await sleep(seconds * 1000);
      continue;
    }
    // Temporary server errors: retry with growing pauses, then return the status as a failure.
    if (res.status >= 500 && attempt < 3) {
      await sleep(DELAY_MS * attempt * 2);
      continue;
    }
    return { status: res.status, body: await res.text() };
  }
}

async function pullList(): Promise<{
  entries: ListEntry[];
  raw: Record<string, unknown>;
}> {
  const byId = new Map<number, ListEntry>();
  const raw: Record<string, unknown> = {};
  for (const scope of SCOPES) {
    const { status, body } = await get(`${SEARCH}?${scope.query}&limit=1000`);
    if (status !== 200) throw new Error(`List ${scope.name}: HTTP ${status}`);
    const json = JSON.parse(body) as {
      courses: ListEntry[];
      numResults: number;
    };
    if (
      json.numResults !== scope.expected ||
      json.courses.length !== json.numResults
    ) {
      throw new Error(
        `List ${scope.name}: expected ${scope.expected}, DAAD says ${json.numResults}, got ${json.courses.length}`,
      );
    }
    raw[scope.name] = json.courses;
    for (const c of json.courses) byId.set(c.id, c);
    console.log(`${scope.name}: ${json.courses.length} programs`);
    await sleep(DELAY_MS);
  }
  // The extra programs have no list row of their own, only an id, and DAAD's detail URL is
  // built from it.
  for (const id of EXTRA_IDS) {
    if (!byId.has(id)) {
      byId.set(id, {
        id,
        courseName: '(extra)',
        academy: '',
        link: `/deutschland/studienangebote/international-programmes/en/detail/${id}/`,
      });
    }
  }
  raw.extra_ids = EXTRA_IDS;
  return { entries: [...byId.values()], raw };
}

// The detail pages do not say which area of study or which type of institution a program is in
// (and the list's `subject` field is only one of several). DAAD's own filters do, so we ask once
// per area, per CS subject and per institution type, and keep the program ids each one returns.
// The area and subject ids and the counts to expect come from the filter tree saved by hand
// (_inbox/daad_eng_cs_filter_tree.json, 2026-10-31).
const TREE_FILE = join(
  __dirname,
  '..',
  '..',
  '_inbox',
  'daad_eng_cs_filter_tree.json',
);
const INSTITUTION_TYPES = [
  { name: 'university', value: 1 },
  { name: 'applied_sciences', value: 2 },
  { name: 'fine_arts', value: 3 },
  { name: 'research_institute', value: 99 },
];

interface TreeNode {
  level: number;
  name: string;
  parent: string | null;
  count: number;
  urlValue: string;
}

async function listIds(query: string, limit = 1000): Promise<number[]> {
  const { status, body } = await get(
    `${SEARCH}?degree[]=2&${query}&limit=${limit}`,
  );
  if (status !== 200) throw new Error(`${query}: HTTP ${status}`);
  const json = JSON.parse(body) as {
    courses: Array<{ id: number }>;
    numResults: number;
  };
  if (json.courses.length !== json.numResults) {
    throw new Error(
      `${query}: DAAD says ${json.numResults}, got ${json.courses.length}`,
    );
  }
  return json.courses.map((c) => c.id);
}

async function pullTags() {
  if (!existsSync(TREE_FILE)) {
    throw new Error(`Missing ${TREE_FILE} (the filter tree saved by hand)`);
  }
  const tree = JSON.parse(await readFile(TREE_FILE, 'utf8')) as TreeNode[];
  // Level 2 = areas (24 engineering + Computer Science), level 3 under Computer Science = subjects.
  const areas = tree.filter((n) => n.level === 2);
  const csSubjects = tree.filter(
    (n) => n.level === 3 && n.parent === 'Computer Science',
  );

  const out = {
    fetchedAt: new Date().toISOString(),
    areas: {} as Record<string, number[]>,
    csSubjects: {} as Record<string, number[]>,
    institutionTypes: {} as Record<string, number[]>,
  };
  const mismatches: string[] = [];

  for (const [target, nodes] of [
    [out.areas, areas],
    [out.csSubjects, csSubjects],
  ] as const) {
    for (const node of nodes) {
      const ids = await listIds(node.urlValue);
      target[node.name] = ids;
      // Same rule as the main pull: a changed filter must not silently give a different set.
      if (ids.length !== node.count) {
        mismatches.push(
          `${node.name}: expected ${node.count}, got ${ids.length}`,
        );
      }
      await sleep(DELAY_MS);
    }
  }
  for (const type of INSTITUTION_TYPES) {
    out.institutionTypes[type.name] = await listIds(
      `tyi[]=${type.value}`,
      3000,
    );
    await sleep(DELAY_MS);
  }

  await writeFile(join(OUT, 'tags.json'), JSON.stringify(out, null, 2));
  console.log(
    `Saved tags.json: ${areas.length} areas, ${csSubjects.length} CS subjects, ${INSTITUTION_TYPES.length} institution types.`,
  );
  if (mismatches.length > 0) {
    throw new Error(
      `Counts differ from the filter tree:\n${mismatches.join('\n')}`,
    );
  }
}

async function main() {
  if (process.argv.includes('--tags')) {
    await mkdir(OUT, { recursive: true });
    await pullTags();
    return;
  }

  const limitArg = process.argv.indexOf('--limit');
  const limit = limitArg > -1 ? Number(process.argv[limitArg + 1]) : Infinity;

  await mkdir(DETAIL_DIR, { recursive: true });
  const { entries, raw } = await pullList();
  console.log(`Merged: ${entries.length} different programs`);
  await writeFile(
    join(OUT, 'list.json'),
    JSON.stringify(
      { fetchedAt: new Date().toISOString(), scopes: raw },
      null,
      2,
    ),
  );

  const manifestPath = join(OUT, 'manifest.json');
  const manifest: ManifestRow[] = existsSync(manifestPath)
    ? JSON.parse(await readFile(manifestPath, 'utf8'))
    : [];
  const failures: Array<{ id: number; reason: string }> = [];
  let fetched = 0;
  let skipped = 0;

  try {
    for (const entry of entries.slice(0, limit)) {
      const file = join(DETAIL_DIR, `${entry.id}.html`);
      if (existsSync(file)) {
        skipped++;
        continue;
      }
      const url = BASE + entry.link;
      try {
        const { status, body } = await get(url);
        if (status !== 200) {
          failures.push({ id: entry.id, reason: `HTTP ${status}` });
        } else {
          await writeFile(file, body);
          manifest.push({
            id: entry.id,
            url,
            fetchedAt: new Date().toISOString(),
            status,
            bytes: Buffer.byteLength(body),
            sha256: createHash('sha256').update(body).digest('hex'),
          });
          fetched++;
          if (fetched % 25 === 0) console.log(`...${fetched} fetched`);
        }
      } catch (error) {
        if (error instanceof BlockedError) throw error;
        failures.push({ id: entry.id, reason: String(error) });
      }
      await sleep(DELAY_MS);
    }
  } finally {
    // Always save progress, also when we stop because of a block.
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2));
    await writeFile(
      join(OUT, 'failures.json'),
      JSON.stringify(failures, null, 2),
    );
    console.log(
      `Fetched ${fetched}, skipped (already saved) ${skipped}, failed ${failures.length}.`,
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
