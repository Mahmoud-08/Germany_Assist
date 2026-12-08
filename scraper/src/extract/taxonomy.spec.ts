import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CEFR_LEVELS, CS_SPECIALTIES, ENGINEERING_AREAS } from './taxonomy.js';

// These tests read the api's own files, so a renamed or added specialty there fails here.
// The worker's CI job installs only the worker's packages, so a file of the api may be LOADED
// only if it imports nothing from node_modules (taxonomy.ts does not). profile.rules.ts pulls in
// the content loader and its packages, so for that one we read the text of one line instead.
const apiPath = (relative: string) =>
  fileURLToPath(new URL(`../../../app/api/src/${relative}`, import.meta.url));

describe('the worker copy of the field names', () => {
  it('matches the api taxonomy exactly', async () => {
    // A dynamic import with a computed path keeps the api out of the worker's TypeScript project.
    const api = (await import(
      pathToFileURL(apiPath('programs/taxonomy.ts')).href
    )) as {
      CS_SPECIALTIES: string[];
      ENGINEERING_AREAS: readonly string[];
    };
    expect([...CS_SPECIALTIES].sort()).toEqual([...api.CS_SPECIALTIES].sort());
    expect([...ENGINEERING_AREAS]).toEqual([...api.ENGINEERING_AREAS]);
  });

  it('matches the api CEFR levels exactly', () => {
    const source = readFileSync(apiPath('profile/profile.rules.ts'), 'utf8');
    const match = /export const CEFR_LEVELS = \[([^\]]+)\]/.exec(source);
    expect(match, 'CEFR_LEVELS not found in profile.rules.ts').not.toBeNull();
    const apiLevels = [...match![1].matchAll(/'([A-C][12])'/g)].map(
      (m) => m[1],
    );
    expect([...CEFR_LEVELS]).toEqual(apiLevels);
  });
});
