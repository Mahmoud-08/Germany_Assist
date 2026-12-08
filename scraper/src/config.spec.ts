import { describe, expect, it } from 'vitest';
import { loadConfig, requireApiKey } from './config.js';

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

  it('works without an Anthropic key (fetching needs none) and defaults the model', () => {
    const config = loadConfig({
      DATABASE_URL: 'postgresql://x',
      ANTHROPIC_API_KEY: '',
    });
    expect(config.ANTHROPIC_API_KEY).toBeUndefined();
    expect(config.EXTRACT_MODEL).toBe('claude-opus-5-5');
  });

  it('the extraction refuses to start without a key, and says where to get one', () => {
    const config = loadConfig({ DATABASE_URL: 'postgresql://x' });
    expect(() => requireApiKey(config)).toThrow(/console.anthropic.com/);
    expect(
      requireApiKey(
        loadConfig({ DATABASE_URL: 'postgresql://x', ANTHROPIC_API_KEY: 'k' }),
      ),
    ).toBe('k');
  });
});
