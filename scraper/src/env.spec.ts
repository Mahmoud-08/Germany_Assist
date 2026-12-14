import { describe, expect, it } from 'vitest';
import { keysToOverride } from './env.js';

describe('keysToOverride', () => {
  it('lets the file win for the API keys only', () => {
    expect(
      keysToOverride({
        GEMINI_API_KEY: 'from-file',
        ANTHROPIC_API_KEY: 'claude-file',
        DATABASE_URL: 'postgresql://file',
      }),
    ).toEqual({
      GEMINI_API_KEY: 'from-file',
      ANTHROPIC_API_KEY: 'claude-file',
    });
  });

  it('leaves a key alone when the file has none or an empty one', () => {
    expect(keysToOverride({ GEMINI_API_KEY: '' })).toEqual({});
    expect(keysToOverride({})).toEqual({});
  });
});
