import { existsSync, readFileSync } from 'node:fs';
import { config, parse } from 'dotenv';

// Loads scraper/.env into process.env. Import it first, instead of 'dotenv/config'.
//
// dotenv never overwrites a variable that is already set, which is right for most settings (a
// value set on purpose for one command wins). For the API keys it is a trap (GM-66): Windows had
// an old GEMINI_API_KEY in the user's own settings, it silently won over the file, and Google
// answered "API key not valid". So for the keys only, the file wins. Nothing in Windows changes.
export const KEYS_FROM_FILE = [
  'GEMINI_API_KEY',
  'GEMINI_API_KEY2',
  'GEMINI_API_KEY3',
  'GEMINI_API_KEY4',
  'SUPABASE_URL',
  'ANTHROPIC_API_KEY',
  'GROQ_API_KEY',
] as const;

// The variables to set so the file's keys win. Pure, so it can be tested without files.
export function keysToOverride(
  fileVars: Record<string, string>,
): Record<string, string> {
  return Object.fromEntries(
    KEYS_FROM_FILE.filter((k) => fileVars[k]).map((k) => [k, fileVars[k]]),
  );
}

export function loadEnv(path = '.env'): void {
  config({ path, quiet: true });
  if (!existsSync(path)) return;
  Object.assign(process.env, keysToOverride(parse(readFileSync(path))));
}

loadEnv();
