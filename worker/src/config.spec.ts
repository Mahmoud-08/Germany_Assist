import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

describe('loadConfig', () => {
  it('accepts a postgresql connection string', () => {
    const config = loadConfig({
      DATABASE_URL: 'postgresql://u:p@localhost:15433/db',
    });
    expect(config.DATABASE_URL).toBe('postgresql://u:p@localhost:15433/db');
  });

  it('refuses a missing DATABASE_URL and names it', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
  });

  it('refuses a value that is not a postgres url', () => {
    expect(() => loadConfig({ DATABASE_URL: 'mysql://x' })).toThrow(
      /postgresql/,
    );
  });
});
