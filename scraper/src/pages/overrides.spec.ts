import { describe, expect, it } from 'vitest';
import { parseOverrides, websiteOf } from './overrides.js';

describe('website overrides (GM-68)', () => {
  const map = parseOverrides(
    JSON.stringify({
      overrides: {
        '8265': { url: 'https://new.example/de', found: 'x', checked: false },
      },
    }),
  );

  it('uses the override for its program and DAAD address for the others', () => {
    expect(websiteOf('8265', 'https://old.example/dead', map)).toBe(
      'https://new.example/de',
    );
    expect(websiteOf('1', 'https://daad.example/p', map)).toBe(
      'https://daad.example/p',
    );
    expect(websiteOf(null, null, map)).toBeNull();
  });

  it('refuses a broken entry instead of fetching a wrong address', () => {
    expect(() =>
      parseOverrides(
        JSON.stringify({ overrides: { abc: { url: 'not a url' } } }),
      ),
    ).toThrow(/bad entry/);
  });

  it('the committed file loads', () => {
    expect(websiteOf('8265', null)).toMatch(/^https:\/\/www\.uni-weimar\.de\//);
  });
});
