import { parsedProgram } from './daad.testing';
import {
  checkList,
  checkPage,
  checkPageRun,
  checkTagCoverage,
  GUARD,
  lostBlocks,
} from './daad.guard';

describe('checkList', () => {
  const ok = { name: 'engineering', numResults: 474, rows: 474 };

  it('accepts the real 2026-12-02 numbers (467 -> 474, 2 of 716 gone)', () => {
    expect(
      checkList({
        scopes: [ok, { name: 'computer_science', numResults: 294, rows: 294 }],
        previousCounts: { engineering: 467, computer_science: 284 },
        shownCount: 716,
        removedCount: 2,
      }),
    ).toEqual([]);
  });

  it('refuses 0 programs, and a count that does not match the rows sent', () => {
    const refusals = checkList({
      scopes: [
        { name: 'engineering', numResults: 0, rows: 0 },
        { name: 'computer_science', numResults: 294, rows: 100 },
      ],
      previousCounts: null,
      shownCount: 0,
      removedCount: 0,
    });
    expect(refusals).toHaveLength(2);
    expect(refusals[0]).toContain('0 programs');
    expect(refusals[1]).toContain('sent 100');
  });

  it('refuses a scope that moved more than 10% since the last accepted run', () => {
    const refusals = checkList({
      scopes: [{ name: 'engineering', numResults: 400, rows: 400 }],
      previousCounts: { engineering: 467 },
      shownCount: 700,
      removedCount: 0,
    });
    expect(refusals.join()).toContain('467 -> 400');
  });

  it('refuses when more than 5% of the shown programs would disappear', () => {
    const removed = Math.floor(700 * GUARD.maxRemovedShare) + 1;
    expect(
      checkList({
        scopes: [ok],
        previousCounts: null,
        shownCount: 700,
        removedCount: removed,
      }).join(),
    ).toContain(`${removed} of 700 programs would disappear`);
  });

  it('the first run has nothing to compare counts with, and that is fine', () => {
    expect(
      checkList({
        scopes: [ok],
        previousCounts: null,
        shownCount: 0,
        removedCount: 0,
      }),
    ).toEqual([]);
  });
});

describe('checkTagCoverage', () => {
  it('refuses when a listed program has no area', () => {
    const areas = new Map([[1, ['Computer Science']]]);
    expect(checkTagCoverage([1], (id) => areas.get(id) ?? [])).toEqual([]);
    expect(checkTagCoverage([1, 2], (id) => areas.get(id) ?? [])[0]).toContain(
      '1 program(s)',
    );
  });
});

describe('checkPage', () => {
  const real = (id: number) =>
    `<a href="/en/detail/${id}/">x</a>` + ' '.repeat(GUARD.minPageBytes);

  it('accepts a full page that names its own id', () => {
    expect(checkPage(42, real(42), parsedProgram())).toBeNull();
  });

  it('accepts the URL-encoded link form too', () => {
    expect(
      checkPage(
        42,
        'detail%2F42%2F' + ' '.repeat(GUARD.minPageBytes),
        parsedProgram(),
      ),
    ).toBeNull();
  });

  it('refuses a short page, another program, and a page the parser could not read', () => {
    expect(checkPage(42, '<html>error</html>', parsedProgram())).toContain(
      'bytes',
    );
    expect(checkPage(42, real(43), parsedProgram())).toContain('own id');
    // 420 contains 42, so the id must be followed by the slash.
    expect(checkPage(42, real(420), parsedProgram())).toContain('own id');
    expect(checkPage(42, real(42), null)).toContain('could not be parsed');
  });

  it('refuses a page with no name, university or program quote', () => {
    expect(checkPage(42, real(42), parsedProgram({ name: '' }))).toContain(
      'name',
    );
    expect(
      checkPage(42, real(42), parsedProgram({ universityName: '' })),
    ).toContain('university');
    expect(checkPage(42, real(42), parsedProgram({ quote: null }))).toContain(
      'quote',
    );
  });
});

describe('lostBlocks', () => {
  it('nothing lost when the blocks are still there', () => {
    expect(lostBlocks(parsedProgram(), parsedProgram())).toEqual([]);
  });

  it('names each block that was there and is now empty', () => {
    expect(
      lostBlocks(
        parsedProgram(),
        parsedProgram({ fees: [], deadlines: [], requirements: [] }),
      ),
    ).toEqual(['fees', 'deadlines', 'language requirements']);
  });

  it('a block that was never there is not "lost"', () => {
    expect(
      lostBlocks(parsedProgram({ fees: [] }), parsedProgram({ fees: [] })),
    ).toEqual([]);
  });
});

describe('checkPageRun', () => {
  it('accepts a normal month (a few changed pages)', () => {
    expect(
      checkPageRun({
        total: 700,
        changed: 30,
        unreadable: 2,
        acceptMassChange: false,
      }),
    ).toEqual([]);
  });

  it('refuses more than 20% changed, unless the person accepts it', () => {
    const run = { total: 700, changed: 500, unreadable: 0 };
    expect(checkPageRun({ ...run, acceptMassChange: false })[0]).toContain(
      '--accept-mass-change',
    );
    expect(checkPageRun({ ...run, acceptMassChange: true })).toEqual([]);
  });

  it('never lets many unreadable pages through, even when accepted', () => {
    expect(
      checkPageRun({
        total: 700,
        changed: 0,
        unreadable: 100,
        acceptMassChange: true,
      })[0],
    ).toContain('parser');
  });

  it('refuses a run with no pages', () => {
    expect(
      checkPageRun({
        total: 0,
        changed: 0,
        unreadable: 0,
        acceptMassChange: false,
      }),
    ).toHaveLength(1);
  });
});
