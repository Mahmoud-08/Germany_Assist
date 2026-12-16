import 'reflect-metadata';
import { ListProgramsQuery } from './dto/list-programs.query';
import {
  filterParts,
  intakePart,
  kindPart,
  tuitionPart,
} from './program-filters';

// The conditions are Prisma "where" objects; these tests check the rules they encode. That the
// database answers them the same way was checked against the real data (progress.md, GM-69).
describe('program filters', () => {
  const query = (overrides: Partial<ListProgramsQuery> = {}) =>
    Object.assign(new ListProgramsQuery(), overrides);

  it('sends no part when none of the three filters is set', () => {
    expect(filterParts(query({ q: 'ai', category: 'Engineering' }))).toEqual(
      [],
    );
  });

  it('gives one part per filter that is set', () => {
    expect(
      filterParts(query({ kind: ['dual'], intake: ['both'], tuition: 'none' })),
    ).toHaveLength(3);
  });

  describe('institution group', () => {
    it('matches the chosen groups, unknown is a university no rule knows', () => {
      expect(kindPart(['technical_university', 'dual'])).toEqual({
        match: {
          university: { kind: { in: ['technical_university', 'dual'] } },
        },
        unknown: { university: { kind: 'unknown' } },
      });
    });
  });

  describe('start term', () => {
    it('"winter" includes programs that start in both terms', () => {
      expect(intakePart(['winter']).match).toEqual({
        OR: [{ startTerms: { has: 'winter' } }],
      });
    });

    it('"both" needs both terms', () => {
      expect(intakePart(['both']).match).toEqual({
        OR: [{ startTerms: { hasEvery: ['winter', 'summer'] } }],
      });
    });

    it('unknown is a program with no start term at all', () => {
      expect(intakePart(['summer']).unknown).toEqual({
        startTerms: { isEmpty: true },
      });
    });
  });

  describe('tuition', () => {
    // The Egyptian rule: the non_eu row, else the "all" row (never the EU row).
    const egyptian = (row: object) => ({
      OR: [
        {
          fees: {
            some: { kind: 'tuition', applicantGroup: 'non_eu', ...row },
          },
        },
        {
          AND: [
            { fees: { none: { kind: 'tuition', applicantGroup: 'non_eu' } } },
            {
              fees: {
                some: { kind: 'tuition', applicantGroup: 'all', ...row },
              },
            },
          ],
        },
      ],
    });
    const free = { OR: [{ status: 'no' }, { status: 'yes', amount: 0 }] };

    it('"no fees" is a "no" row or a stated 0', () => {
      expect(tuitionPart('none').match).toEqual(egyptian(free));
    });

    it('"up to 5000" includes free programs and amounts up to 5000', () => {
      expect(tuitionPart('max5000').match).toEqual(
        egyptian({ OR: [free, { status: 'yes', amount: { lte: 5000 } }] }),
      );
    });

    it('unknown is everything that is not a "no" or a "yes" with an amount', () => {
      expect(tuitionPart('max500').unknown).toEqual({
        NOT: egyptian({
          OR: [{ status: 'no' }, { status: 'yes', amount: { not: null } }],
        }),
      });
    });

    it('never looks at the EU row', () => {
      const text = JSON.stringify(tuitionPart('none'));
      expect(text).not.toContain('"eu"');
    });
  });
});
