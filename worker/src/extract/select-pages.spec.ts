import { describe, expect, it } from 'vitest';
import { choosePages, type PageCandidate } from './select-pages.js';

const page = (over: Partial<PageCandidate>): PageCandidate => ({
  pageId: over.url ?? 'x',
  versionId: `v-${over.url ?? 'x'}`,
  url: 'https://uni.example/x',
  level: 1,
  score: 2,
  isPdf: false,
  text: 'some text',
  ...over,
});

describe('choosePages', () => {
  it('puts the program website first, then higher scores, then nearer pages', () => {
    const result = choosePages([
      page({ url: 'https://u/deep', level: 2, score: 5 }),
      page({ url: 'https://u/near', level: 1, score: 5 }),
      page({ url: 'https://u/low', level: 1, score: 2 }),
      page({ url: 'https://u/root', level: 0, score: 0 }),
    ]);
    expect(result.pages.map((p) => [p.id, p.url])).toEqual([
      ['P1', 'https://u/root'],
      ['P2', 'https://u/near'],
      ['P3', 'https://u/deep'],
      ['P4', 'https://u/low'],
    ]);
  });

  it('leaves a page out whole when it does not fit, and still takes smaller ones after it', () => {
    const result = choosePages(
      [
        page({ url: 'https://u/root', level: 0, text: 'a'.repeat(40) }),
        page({ url: 'https://u/big', score: 9, text: 'b'.repeat(80) }),
        page({ url: 'https://u/small', score: 1, text: 'c'.repeat(50) }),
      ],
      100,
    );
    expect(result.pages.map((p) => p.url)).toEqual([
      'https://u/root',
      'https://u/small',
    ]);
    expect(result.chars).toBe(90);
    expect(result.skipped).toEqual([
      {
        pageId: 'https://u/big',
        url: 'https://u/big',
        chars: 80,
        reason: 'over_cap',
      },
    ]);
  });

  it('lists a page with no text (a scan) as skipped, never sends it', () => {
    const result = choosePages([
      page({ url: 'https://u/scan.pdf', isPdf: true, text: '  ' }),
    ]);
    expect(result.pages).toEqual([]);
    expect(result.skipped[0].reason).toBe('no_text');
  });
});
