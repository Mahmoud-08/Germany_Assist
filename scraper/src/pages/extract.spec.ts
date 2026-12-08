import { describe, expect, it } from 'vitest';
import { contentHash, extractPage } from './extract.js';

const long =
  'The programme teaches distributed systems and machine learning. '.repeat(5);

const page = (body: string, head = '') =>
  `<html><head><title> My  Programme </title>${head}</head><body>${body}</body></html>`;

describe('extractPage', () => {
  it('prefers <main> and drops navigation, footer and scripts', () => {
    const html = page(
      `<nav>Home Menu</nav><header>Logo</header>
       <main><h1>Admission</h1><p>${long}</p><script>var t=1</script></main>
       <footer>Imprint</footer>`,
    );
    const { text, title } = extractPage(html, 'https://x.de/a');
    expect(title).toBe('My Programme');
    expect(text).toContain('Admission');
    expect(text).toContain('distributed systems');
    expect(text).not.toContain('Home Menu');
    expect(text).not.toContain('Imprint');
    expect(text).not.toContain('var t');
  });

  it('puts each block on its own line and collapses spaces', () => {
    const { text } = extractPage(
      page(`<main><p>one   two</p><p>three<br>four</p><p>${long}</p></main>`),
      'https://x.de/',
    );
    expect(text.split('\n').slice(0, 3)).toEqual(['one two', 'three', 'four']);
  });

  it('falls back to the body when there is no <main>', () => {
    const { text } = extractPage(page(`<div>${long}</div>`), 'https://x.de/');
    expect(text).toContain('machine learning');
  });

  it('collects http(s) links as absolute URLs without fragments or duplicates', () => {
    const { links } = extractPage(
      page(
        `<main><a href="/rules.pdf#p2">Rules</a><a href="/rules.pdf">Rules again</a>
         <a href="mailto:a@b.de">mail</a><a href="https://y.de/z">Z</a><p>${long}</p></main>`,
      ),
      'https://x.de/start',
    );
    expect(links).toEqual([
      { href: 'https://x.de/rules.pdf', label: 'Rules' },
      { href: 'https://y.de/z', label: 'Z' },
    ]);
  });

  it('does not put an icon (svg style) into the link text', () => {
    const { links } = extractPage(
      page(
        `<main><a href="/r.pdf"><svg><style>.st0{fill:currentColor;}</style></svg>pdf 205 KB Prüfungsordnung</a><p>${long}</p></main>`,
      ),
      'https://x.de/start',
    );
    expect(links[0].label).toBe('pdf 205 KB Prüfungsordnung');
  });
});

describe('contentHash', () => {
  it('is the same for the same text and different for an edited text', () => {
    expect(contentHash('abc')).toBe(contentHash('abc'));
    expect(contentHash('abc')).not.toBe(contentHash('abd'));
  });

  it('does not change when only a script changes', () => {
    const make = (token: string) =>
      extractPage(
        page(
          `<main><p>${long}</p></main><script>var token="${token}"</script>`,
        ),
        'https://x.de/',
      ).text;
    expect(contentHash(make('aaa'))).toBe(contentHash(make('bbb')));
  });
});
