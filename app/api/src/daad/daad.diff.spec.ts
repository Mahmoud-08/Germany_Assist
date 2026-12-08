import { diffList, diffProgram, diffTopics, stable } from './daad.diff';
import { parsedProgram } from './daad.testing';
import { ProgramTopics } from './daad.topics';

describe('diffList', () => {
  it('finds new, gone and returned programs; ignores hidden ones that stay gone', () => {
    const known = [
      { daadRef: 1, delisted: false }, // still there
      { daadRef: 2, delisted: false }, // gone
      { daadRef: 3, delisted: true }, // back
      { daadRef: 4, delisted: true }, // still gone, already hidden
    ];
    expect(diffList(known, [1, 3, 5, 9])).toEqual({
      added: [5, 9],
      removed: [2],
      returned: [3],
    });
  });

  it('an unchanged list has no changes', () => {
    expect(diffList([{ daadRef: 1, delisted: false }], [1])).toEqual({
      added: [],
      removed: [],
      returned: [],
    });
  });
});

describe('diffProgram', () => {
  it('the same page has no changes', () => {
    expect(diffProgram(parsedProgram(), parsedProgram())).toEqual([]);
  });

  it('a new tuition amount is a value change with before and after', () => {
    const after = parsedProgram();
    after.fees = [{ ...after.fees[0], amount: '1800', quote: '1,800 EUR' }];
    const [change] = diffProgram(parsedProgram(), after);
    expect(change).toMatchObject({ field: 'fees', wordingOnly: false });
    expect((change.after as Array<{ amount: string }>)[0].amount).toBe('1800');
  });

  it('only a reworded sentence is a wording change', () => {
    const after = parsedProgram();
    after.deadlines = [{ ...after.deadlines[0], quote: 'Deadline: 15 July' }];
    expect(diffProgram(parsedProgram(), after)).toEqual([
      expect.objectContaining({ field: 'deadlines', wordingOnly: true }),
    ]);
  });

  it('the order of rows on the page does not matter', () => {
    const two = parsedProgram();
    two.deadlines = [
      two.deadlines[0],
      {
        ...two.deadlines[0],
        intake: 'summer',
        closesMonth: 1,
        quote: 'until 15 January',
      },
    ];
    const swapped = parsedProgram({ deadlines: [...two.deadlines].reverse() });
    expect(diffProgram(two, swapped)).toEqual([]);
  });

  it('plain fields are compared too (start terms, website)', () => {
    const changes = diffProgram(
      parsedProgram(),
      parsedProgram({
        startTerms: ['winter', 'summer'],
        officialUrl: 'https://example.org/new',
      }),
    );
    expect(changes.map((c) => c.field)).toEqual(['startTerms', 'officialUrl']);
  });
});

describe('diffTopics', () => {
  const now: ProgramTopics = {
    category: 'Computer Science',
    specialties: ['Artificial Intelligence', 'Data Science'],
    subjectGroup: 'Mathematics, Natural Sciences',
    areaOfStudy: 'Computer Science',
    subjects: ['Computer Science'],
    universityType: 'university',
    unmapped: [],
  };

  it('the same topics in another order are no change', () => {
    expect(
      diffTopics(
        { ...now, specialties: ['Data Science', 'Artificial Intelligence'] },
        now,
      ),
    ).toEqual([]);
  });

  it('a new category is a change', () => {
    expect(diffTopics({ ...now, category: 'Engineering' }, now)).toEqual([
      {
        field: 'category',
        before: 'Engineering',
        after: 'Computer Science',
        wordingOnly: false,
      },
    ]);
  });
});

describe('stable', () => {
  it('key order does not change the result', () => {
    expect(stable({ a: 1, b: { c: 2, d: 3 } })).toBe(
      stable({ b: { d: 3, c: 2 }, a: 1 }),
    );
  });
});
