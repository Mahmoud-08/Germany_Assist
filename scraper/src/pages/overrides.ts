import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// GM-68: program websites whose DAAD address is dead or wrong (data/website-overrides.json). The
// fetch, the extraction, the status and the trail all ask `websiteOf` instead of reading
// program.official_url directly, so one entry fixes the program everywhere. DAAD's own address
// stays in the database: the DAAD sync would overwrite an edit there.

const FILE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'data',
  'website-overrides.json',
);

interface Entry {
  url: string;
  found: string;
  checked: boolean;
}

export function parseOverrides(json: string): Map<string, string> {
  const data = JSON.parse(json) as { overrides?: Record<string, Entry> };
  const map = new Map<string, string>();
  for (const [daadRef, entry] of Object.entries(data.overrides ?? {})) {
    if (!/^\d+$/.test(daadRef) || !URL.canParse(entry.url))
      throw new Error(`website-overrides.json: bad entry "${daadRef}"`);
    map.set(daadRef, entry.url);
  }
  return map;
}

let cached: Map<string, string> | null = null;

function overrides(): Map<string, string> {
  cached ??= parseOverrides(readFileSync(FILE, 'utf-8'));
  return cached;
}

// The address to fetch and read for a program: the override when there is one, else DAAD's.
export function websiteOf(
  daadRef: string | null,
  officialUrl: string | null,
  map: Map<string, string> = overrides(),
): string | null {
  return (daadRef ? map.get(daadRef) : undefined) ?? officialUrl;
}
