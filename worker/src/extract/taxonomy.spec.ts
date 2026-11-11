import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CEFR_LEVELS, CS_SPECIALTIES, ENGINEERING_AREAS } from './taxonomy.js';

// Loads the api's own files, so a renamed or added specialty there fails here. A dynamic import
// with a computed path keeps the api out of the worker's TypeScript project.
const apiFile = (relative: string) =>
  pathToFileURL(
    fileURLToPath(new URL(`../../../api/src/${relative}`, import.meta.url)),
  ).href;

describe('the worker copy of the field names', () => {
  it('matches the api taxonomy exactly', async () => {
    const api = (await import(apiFile('programs/taxonomy.ts'))) as {
      CS_SPECIALTIES: string[];
      ENGINEERING_AREAS: readonly string[];
    };
    expect([...CS_SPECIALTIES].sort()).toEqual([...api.CS_SPECIALTIES].sort());
    expect([...ENGINEERING_AREAS]).toEqual([...api.ENGINEERING_AREAS]);
  });

  it('matches the api CEFR levels exactly', async () => {
    const api = (await import(apiFile('profile/profile.rules.ts'))) as {
      CEFR_LEVELS: readonly string[];
    };
    expect([...CEFR_LEVELS]).toEqual([...api.CEFR_LEVELS]);
  });
});
