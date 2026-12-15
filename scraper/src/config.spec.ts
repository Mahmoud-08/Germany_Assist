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

  // GM-66: Gemini's free tier is the default provider.
  it('works without a key (fetching needs none) and defaults to free Gemini', () => {
    const config = loadConfig({
      DATABASE_URL: 'postgresql://x',
      GEMINI_API_KEY: '',
    });
    expect(config.GEMINI_API_KEY).toBeUndefined();
    expect(config.EXTRACT_PROVIDER).toBe('gemini');
    expect(config.EXTRACT_MODEL).toBe('gemini-4-hydrogen');
    expect(config.EXTRACT_RPM).toBe(5);
  });

  it('Claude stays an option, with its own default model', () => {
    const config = loadConfig({
      DATABASE_URL: 'postgresql://x',
      EXTRACT_PROVIDER: 'claude',
    });
    expect(config.EXTRACT_MODEL).toBe('claude-opus-5-5');
  });

  it("refuses a model that doesn't belong to the provider", () => {
    // A leftover Claude model name in .env must never be sent to Google.
    expect(() =>
      loadConfig({
        DATABASE_URL: 'postgresql://x',
        EXTRACT_MODEL: 'claude-opus-5-5',
      }),
    ).toThrow(/EXTRACT_MODEL/);
    expect(() =>
      loadConfig({
        DATABASE_URL: 'postgresql://x',
        EXTRACT_PROVIDER: 'openai',
      }),
    ).toThrow(/EXTRACT_PROVIDER/);
  });

  it('reads the model list for the batch run, in order, each with its pace', () => {
    const config = loadConfig({
      DATABASE_URL: 'postgresql://x',
      EXTRACT_MODELS: 'gemini-4-hydrogen:5, gemini-3.6-flash:15',
    });
    expect(config.EXTRACT_MODELS).toEqual([
      { model: 'gemini-4-hydrogen', rpm: 5 },
      { model: 'gemini-3.6-flash', rpm: 15 },
    ]);
  });

  it('without a list, the batch run uses the one model at EXTRACT_RPM', () => {
    expect(
      loadConfig({ DATABASE_URL: 'postgresql://x', EXTRACT_RPM: '7' })
        .EXTRACT_MODELS,
    ).toEqual([{ model: 'gemini-4-hydrogen', rpm: 7 }]);
  });

  it('refuses a broken model list: no pace, a twice-listed model, another provider', () => {
    for (const bad of [
      'gemini-4-hydrogen',
      'gemini-4-hydrogen:0',
      'gemini-4-hydrogen:5,gemini-4-hydrogen:5',
      'gemini-4-hydrogen:5,claude-opus-5-5:5',
    ])
      expect(() =>
        loadConfig({ DATABASE_URL: 'postgresql://x', EXTRACT_MODELS: bad }),
      ).toThrow(/EXTRACT_MODELS/);
  });

  it('reads the requests-per-minute limit as a number', () => {
    expect(
      loadConfig({ DATABASE_URL: 'postgresql://x', EXTRACT_RPM: '15' })
        .EXTRACT_RPM,
    ).toBe(15);
    expect(() =>
      loadConfig({ DATABASE_URL: 'postgresql://x', EXTRACT_RPM: '0' }),
    ).toThrow(/EXTRACT_RPM/);
  });

  it("the extraction refuses to start without its provider's key, and says where to get one", () => {
    const gemini = loadConfig({ DATABASE_URL: 'postgresql://x' });
    expect(() => requireApiKey(gemini)).toThrow(/aistudio.google.com/);
    expect(
      requireApiKey(
        loadConfig({ DATABASE_URL: 'postgresql://x', GEMINI_API_KEY: 'g' }),
      ),
    ).toBe('g');
    const claude = loadConfig({
      DATABASE_URL: 'postgresql://x',
      EXTRACT_PROVIDER: 'claude',
      GEMINI_API_KEY: 'g',
    });
    expect(() => requireApiKey(claude)).toThrow(/console.anthropic.com/);
  });
});

describe('Groq lanes (GM-68)', () => {
  const base = {
    DATABASE_URL: 'postgresql://u:p@localhost:15433/db',
    EXTRACT_MODELS: 'gemini-3.8-flash:5,groq/openai/gpt-oss-120b:30',
  };
  it('accepts a groq/ model next to Gemini when GROQ_API_KEY is set', () => {
    const config = loadConfig({ ...base, GROQ_API_KEY: 'k' });
    expect(config.EXTRACT_MODELS.map((m) => m.model)).toEqual([
      'gemini-3.8-flash',
      'groq/openai/gpt-oss-120b',
    ]);
  });
  it('refuses a groq/ model without GROQ_API_KEY and names it', () => {
    expect(() => loadConfig(base)).toThrow(/GROQ_API_KEY/);
  });
});

describe('excluded models (GM-68)', () => {
  it('refuses Flash-Lite in EXTRACT_MODELS', () => {
    expect(() =>
      loadConfig({
        DATABASE_URL: 'postgresql://u:p@localhost:15433/db',
        EXTRACT_MODELS: 'gemini-3.8-flash:5,gemini-3.5-flash-lite:15',
      }),
    ).toThrow(/flash-lite is excluded/);
  });
});
