import { describe, expect, it } from 'vitest';
import type { ProgramListItem } from '../api/client';
import {
  activeChips,
  activeFilterCount,
  filtersFromParams,
  tuitionKnown,
  unknownNotes,
} from './programFilters';

const program = (overrides: Partial<ProgramListItem> = {}): ProgramListItem => ({
  id: 'p1',
  name: 'AI',
  degreeType: 'Master of Science',
  areaOfStudy: null,
  category: 'Computer Science',
  specialties: [],
  teachingLanguages: ['English'],
  studyModes: [],
  startTerms: ['winter'],
  durationSemesters: 4,
  verificationStatus: 'unverified',
  university: {
    id: 'u1',
    name: 'X',
    city: 'Y',
    type: 'university',
    kind: 'research_university',
  },
  fees: [{ applicantGroup: 'all', status: 'no', amount: null }],
  requirements: [],
  ...overrides,
});

describe('filtersFromParams', () => {
  it('reads every filter back from a shared link', () => {
    const f = filtersFromParams(
      new URLSearchParams(
        'q=m%C3%BCnchen&kind=dual&kind=technical_university&intake=both&tuition=max500&page=2',
      ),
    );
    expect(f).toMatchObject({
      q: 'münchen',
      kind: ['dual', 'technical_university'],
      intake: 'both',
      tuition: 'max500',
      page: 2,
    });
  });

  it('leaves out what is not in the link, and starts at page 1', () => {
    const f = filtersFromParams(new URLSearchParams(''));
    expect(f).toMatchObject({ kind: [], specialty: [], page: 1 });
    expect(f.tuition).toBeUndefined();
    expect(f.q).toBeUndefined();
  });
});

describe('activeChips', () => {
  it('names every active filter once, with the same label as the controls', () => {
    const chips = activeChips(
      filtersFromParams(new URLSearchParams('q=ai&kind=dual&tuition=none&intake=both')),
    );
    expect(chips.map((c) => c.label)).toEqual(['“ai”', 'Dual', 'Both semesters', 'No fees']);
  });

  it('gives each value of a repeatable filter its own chip', () => {
    const chips = activeChips(
      filtersFromParams(new URLSearchParams('kind=dual&kind=technical_university')),
    );
    expect(chips.map((c) => [c.param, c.value])).toEqual([
      ['kind', 'dual'],
      ['kind', 'technical_university'],
    ]);
  });

  it('does not count the search box as a filter', () => {
    expect(activeFilterCount(filtersFromParams(new URLSearchParams('q=ai&tuition=none')))).toBe(1);
  });
});

describe('tuitionKnown', () => {
  it('uses the non_eu row before the "all" row, never the EU row', () => {
    expect(
      tuitionKnown([
        { applicantGroup: 'non_eu', status: 'unknown', amount: null },
        { applicantGroup: 'all', status: 'no', amount: null },
      ]),
    ).toBe(false);
    expect(tuitionKnown([{ applicantGroup: 'eu', status: 'no', amount: null }])).toBe(false);
  });

  it('a "yes" needs an amount to be known', () => {
    expect(tuitionKnown([{ applicantGroup: 'all', status: 'yes', amount: null }])).toBe(false);
    expect(tuitionKnown([{ applicantGroup: 'all', status: 'yes', amount: '1500.00' }])).toBe(true);
  });
});

describe('unknownNotes', () => {
  const f = filtersFromParams(new URLSearchParams('kind=dual&intake=winter&tuition=none'));

  it('says nothing when the values are known', () => {
    expect(unknownNotes(program(), f)).toEqual([]);
  });

  it('names each unknown value, only for the filters that are on', () => {
    const p = program({
      university: {
        id: 'u',
        name: 'Hertie School',
        city: 'Berlin',
        type: 'university',
        kind: 'unknown',
      },
      startTerms: [],
      fees: [{ applicantGroup: 'all', status: 'unknown', amount: null }],
    });
    expect(unknownNotes(p, f)).toEqual([
      'University type not known',
      'Start not known',
      'Tuition not known',
    ]);
    expect(unknownNotes(p, filtersFromParams(new URLSearchParams('')))).toEqual([]);
  });
});
