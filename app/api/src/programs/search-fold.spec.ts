import { containsPattern, foldForSearch, foldSql } from './search-fold';

describe('foldForSearch', () => {
  it.each([
    ['München', 'munchen'],
    ['munchen', 'munchen'],
    ['Muenchen', 'munchen'],
    ['MÜNCHEN', 'munchen'],
    ['Düsseldorf', 'dusseldorf'],
    ['Straße', 'strasse'],
    ['strasse', 'strasse'],
    ['Köln', 'koln'],
    ['Koeln', 'koln'],
    ['Universität', 'universitat'],
    ['École', 'ecole'],
  ])('%s folds to %s', (input, folded) => {
    expect(foldForSearch(input)).toBe(folded);
  });

  it('folds what is typed and what is stored the same way', () => {
    // Both sides go through the same steps, so "ae" in English words still matches itself.
    expect(foldForSearch('aerospace')).toBe(foldForSearch('Aerospace'));
  });
});

describe('containsPattern', () => {
  it('wraps the folded, trimmed text in %', () => {
    expect(containsPattern('  München ')).toBe('%munchen%');
  });

  it('takes %, _ and \\ literally', () => {
    expect(containsPattern('50%_a\\b')).toBe('%50\\%\\_a\\\\b%');
  });
});

describe('foldSql', () => {
  it('runs the same steps in SQL: lower, ß, ae/oe/ue, then the accents', () => {
    const sql = foldSql('p.name');
    expect(sql.sql).toBe(
      'translate(replace(replace(replace(replace(lower(p.name), ?, ?), ?, ?), ?, ?), ?, ?), ?, ?)',
    );
    expect(sql.values).toEqual([
      'ß',
      'ss',
      'ae',
      'a',
      'oe',
      'o',
      'ue',
      'u',
      'àáâãäåèéêëìíîïòóôõöùúûüýÿçñ',
      'aaaaaaeeeeiiiiooooouuuuyycn',
    ]);
  });
});
